type NoticePageProps = {
  title: string;
  intro: string;
  children?: React.ReactNode;
};

export function NoticePage({ title, intro, children }: NoticePageProps) {
  return (
    <div className="page-width py-16 lg:py-24">
      <h1 className="max-w-[24ch] text-4xl leading-tight font-bold tracking-tight text-balance sm:text-5xl">
        {title}
      </h1>
      <p className="mt-5 max-w-[60ch] text-lg leading-relaxed text-ink-soft">
        {intro}
      </p>
      {children}
    </div>
  );
}
