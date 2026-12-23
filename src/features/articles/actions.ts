"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { cleanImage } from "@/features/listings/manage";
import {
  type ActionState,
  failed,
  invalid,
  notSaved,
} from "@/lib/actions/result";
import { requireAdmin } from "@/lib/auth/admin";
import {
  idSchema,
  imageTypeOf,
  MAX_IMAGE_BYTES,
  required,
  slugify,
} from "@/lib/validation/admin";
import {
  articleActions,
  articleCategoriesSchema,
  articleSchema,
} from "@/lib/validation/article";

const BUCKET = "article-images";

function done(success: string): ActionState {
  revalidatePath("/", "layout");
  return { success };
}

export async function saveArticle(
  articleId: string | null,
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  const id = idSchema.nullable().safeParse(articleId);
  const input = articleSchema.safeParse(Object.fromEntries(form));
  const categories = articleCategoriesSchema.safeParse(
    form.getAll("category_ids"),
  );
  if (!id.success) return invalid(id.error);
  if (!input.success) return invalid(input.error);
  if (!categories.success) return invalid(categories.error);
  const slug = input.data.slug || slugify(input.data.title);
  if (!slug)
    return { errors: ["Enter a web address using letters or numbers"] };

  const { data, error } = await supabase.rpc("admin_save_article", {
    // The database reads "no article" as "start a new draft".
    article_id: id.data as string,
    input: { ...input.data, slug },
    category_ids: categories.data,
  });
  if (error?.message.includes("article_is_complete"))
    return {
      errors: [
        "A published article needs a summary and text. Unpublish it first",
      ],
    };
  if (error) return failed(error);
  if (id.data) return done("Article saved.");
  revalidatePath("/admin", "layout");
  redirect(`/admin/articles/${data}`);
}

export async function setArticleStatus(
  articleId: string,
  action: (typeof articleActions)[number],
): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  const input = z
    .object({ id: idSchema, action: z.enum(articleActions) })
    .safeParse({ id: articleId, action });
  if (!input.success) return invalid(input.error);
  const { error } = await supabase.rpc("admin_set_article_status", {
    article_id: input.data.id,
    action: input.data.action,
  });
  return error ? failed(error) : done("Status changed.");
}

async function currentCover(
  supabase: Awaited<ReturnType<typeof requireAdmin>>["supabase"],
  id: string,
) {
  const { data } = await supabase
    .from("articles")
    .select("cover_path")
    .eq("id", id)
    .maybeSingle();
  return data;
}

export async function setArticleCover(
  articleId: string,
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  const id = idSchema.safeParse(articleId);
  const alt = required("Picture description", 300).safeParse(
    form.get("cover_alt"),
  );
  if (!id.success) return invalid(id.error);
  if (!alt.success) return invalid(alt.error);
  const article = await currentCover(supabase, id.data);
  if (!article) return notSaved;

  const file = form.get("file");
  const isNew = file instanceof File && file.size > 0;
  let path = article.cover_path;
  if (isNew) {
    if (file.size > MAX_IMAGE_BYTES)
      return { errors: ["The image is larger than 10 MB"] };
    const bytes = new Uint8Array(await file.arrayBuffer());
    const image = imageTypeOf(bytes) ? await cleanImage(bytes) : null;
    if (!image)
      return { errors: ["The file is not a usable JPEG, PNG or WebP image"] };
    path = `${id.data}/${crypto.randomUUID()}.webp`;
    const upload = await supabase.storage
      .from(BUCKET)
      .upload(path, image, { contentType: "image/webp" });
    if (upload.error) return failed({ message: upload.error.message });
  }
  if (!path) return { errors: ["Choose an image file"] };

  const { error } = await supabase.rpc("admin_set_article_cover", {
    article_id: id.data,
    path,
    alt: alt.data,
  });
  if (error) {
    if (isNew) await supabase.storage.from(BUCKET).remove([path]);
    return failed(error);
  }
  if (isNew && article.cover_path)
    await removeFile(supabase, article.cover_path);
  return done("Cover saved.");
}

export async function removeArticleCover(
  articleId: string,
): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  const id = idSchema.safeParse(articleId);
  if (!id.success) return invalid(id.error);
  const article = await currentCover(supabase, id.data);
  if (!article?.cover_path) return notSaved;
  const { error } = await supabase.rpc("admin_set_article_cover", {
    article_id: id.data,
    // The types do not know that both may be empty.
    path: null as unknown as string,
    alt: null as unknown as string,
  });
  if (error) return failed(error);
  await removeFile(supabase, article.cover_path);
  return done("Cover removed.");
}

async function removeFile(
  supabase: Awaited<ReturnType<typeof requireAdmin>>["supabase"],
  path: string,
) {
  const { error } = await supabase.storage.from(BUCKET).remove([path]);
  if (error) console.error("Article cover file not removed", error);
}
