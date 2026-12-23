begin;
\ir fixtures.psql
select no_plan();
create function pg_temp.article(slug text) returns uuid language sql security definer as $$
  select id from public.articles where slug = article.slug $$;
create function pg_temp.input(extra jsonb default '{}') returns jsonb language sql as $$
  select '{"slug":"buying-a-lathe","title":"Buying a lathe","excerpt":"What to ask first.","body":[{"type":"p","text":[{"text":"Ask."}]}]}'::jsonb || extra $$;
create function pg_temp.of(who text) returns text language sql security definer as $$
  select string_agg(kind, ',' order by created_at) from public.notifications
  where recipient_id = ('00000000-0000-4000-8000-0000000000' || who)::uuid and side = 'buyer' $$;
create function pg_temp.events(slug text) returns text language sql security definer as $$
  select string_agg(e.action || coalesce(':' || e.new_status, ''), ',' order by e.id) from public.admin_audit_events e
  where e.entity_type = 'article' and e.entity_id = pg_temp.article(events.slug) $$;
grant execute on function pg_temp.article(text), pg_temp.input(jsonb), pg_temp.of(text), pg_temp.events(text) to anon, authenticated;

-- Who may write
select pg_temp.sign_out();
select throws_ok($$select public.admin_save_article(null, pg_temp.input(), '{}')$$, '42501', null, 'a visitor cannot write articles');
select pg_temp.sign_in('a1');
select throws_ok($$select public.admin_save_article(null, pg_temp.input(), '{}')$$, '42501', null, 'nor a supplier');
select throws_ok($$insert into public.articles (slug, title) values ('x', 'xxx')$$, '42501', null, 'nor directly');
select pg_temp.sign_in('e1', 'aal1');
select throws_ok($$select public.admin_save_article(null, pg_temp.input(), '{}')$$, '42501', null, 'nor an admin without the code');
select pg_temp.sign_in('e1');
select throws_ok($$insert into public.articles (slug, title) values ('x', 'xxx')$$, '42501', null, 'an admin uses the function too');
select lives_ok($$select public.admin_save_article(null, '{"slug":"empty-one","title":"Empty one"}', '{}')$$, 'a draft needs only a title and address');
select throws_ok($$select public.admin_set_article_status(pg_temp.article('empty-one'), 'publish')$$, '23514', 'Write a summary and the text before you publish', 'an empty article is not published');
select lives_ok($$select public.admin_save_article(null, pg_temp.input(), array['20000000-0000-4000-8000-000000000001']::uuid[])$$, 'an admin writes an article');
select throws_ok($$select public.admin_save_article(null, pg_temp.input(), '{}')$$, '23505', null, 'an address is used once');
select throws_ok($$select public.admin_save_article(pg_temp.article('buying-a-lathe'), pg_temp.input('{"body":"<b>x</b>"}'), '{}')$$, '23514', null, 'the text is a list of blocks, not HTML');

-- Drafts are private
select pg_temp.sign_out();
select is_empty($$select 1 from public.articles$$, 'visitors see no drafts');
select is_empty($$select 1 from public.article_categories$$, 'or their categories');
select pg_temp.sign_in('a1');
select is_empty($$select 1 from public.articles$$, 'nor do suppliers');
select throws_ok($$select public.admin_set_article_status(pg_temp.article('buying-a-lathe'), 'publish')$$, '42501', null, 'and they cannot publish');

-- Followers, publishing and the record
select pg_temp.sign_in('d1');
insert into public.supplier_follows (organization_id) values ('10000000-0000-4000-8000-00000000000a');
select pg_temp.sign_in('e1');
select public.admin_save_article(pg_temp.article('buying-a-lathe'),
  pg_temp.input('{"organization_id":"10000000-0000-4000-8000-00000000000a"}'), '{}');
select lives_ok($$select public.admin_set_article_status(pg_temp.article('buying-a-lathe'), 'publish')$$, 'an admin publishes');
select is(pg_temp.of('d1'), 'followed_article', 'a follower of the supplier hears about it');
select is(pg_temp.of('d2'), null, 'others do not');
select throws_ok($$select public.admin_set_article_status(pg_temp.article('buying-a-lathe'), 'publish')$$, '23514', null, 'not twice');
select throws_ok($$select public.admin_save_article(pg_temp.article('buying-a-lathe'), pg_temp.input('{"body":[]}'), '{}')$$, '23514', null, 'a published article cannot be emptied');
select pg_temp.sign_out();
select is((select title from public.articles), 'Buying a lathe', 'visitors read it');
select pg_temp.sign_in('d1');
select is((select title from public.articles), 'Buying a lathe', 'so do signed-in people');
select is(public.mark_notifications_read(pg_temp.article('buying-a-lathe'), 'buyer'), 1, 'and can mark the news as read');

-- Addresses
select pg_temp.sign_in('e1');
select public.admin_save_article(pg_temp.article('buying-a-lathe'), pg_temp.input('{"slug":"lathe-guide"}'), '{}');
select public.admin_save_article(pg_temp.article('empty-one'), '{"slug":"still-empty","title":"Empty one"}', '{}');
select pg_temp.sign_out();
select is(public.current_slug('article', 'buying-a-lathe'), 'lathe-guide', 'an old address leads to the new one');
select is(public.current_slug('article', 'empty-one'), null, 'a draft never had an address');
select pg_temp.sign_in('e1');
select throws_ok($$select public.admin_save_article(null, pg_temp.input(), '{}')$$, '23505', null, 'an old address is not given away');
select public.admin_set_article_status(pg_temp.article('lathe-guide'), 'unpublish');
select pg_temp.sign_out();
select is(public.current_slug('article', 'buying-a-lathe'), null, 'nothing leads to an unpublished article');
select pg_temp.sign_in('e1');
create temp table first_date as select published_at from public.articles where slug = 'lathe-guide';
select public.admin_set_article_status(pg_temp.article('lathe-guide'), 'publish');
select is((select published_at from public.articles where slug = 'lathe-guide'), (select published_at from first_date), 'the first date stays');
select is(pg_temp.of('d1'), 'followed_article', 'and followers are told once');
select public.admin_set_article_status(pg_temp.article('lathe-guide'), 'archive');
select throws_ok($$select public.admin_set_article_status(pg_temp.article('lathe-guide'), 'publish')$$, '23514', null, 'an archived article is restored first');
select public.admin_set_article_status(pg_temp.article('lathe-guide'), 'restore');
select is(pg_temp.events('lathe-guide'), 'created:draft,edited,categories_changed,status_changed:published,edited,status_changed:draft,status_changed:published,status_changed:archived,status_changed:draft', 'each step is on record');

-- Covers
select lives_ok($$insert into storage.objects (bucket_id, name) values ('article-images', pg_temp.article('lathe-guide') || '/60000000-0000-4000-8000-000000000001.webp')$$, 'an admin uploads a cover');
select throws_ok($$select public.admin_set_article_cover(pg_temp.article('lathe-guide'), 'elsewhere.webp', 'x')$$, '23514', null, 'a cover is in the article''s own folder');
select throws_ok($$select public.admin_set_article_cover(pg_temp.article('lathe-guide'), pg_temp.article('lathe-guide') || '/60000000-0000-4000-8000-000000000001.webp', ' ')$$, '23514', null, 'and has a description');
select lives_ok($$select public.admin_set_article_cover(pg_temp.article('lathe-guide'), pg_temp.article('lathe-guide') || '/60000000-0000-4000-8000-000000000001.webp', 'A lathe')$$, 'then it is set');
select pg_temp.sign_out();
select is_empty($$select 1 from storage.objects where bucket_id = 'article-images'$$, 'the cover of a draft is private');
select pg_temp.sign_in('a1');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('article-images', 'x.webp')$$, '42501', null, 'suppliers cannot upload covers');
select pg_temp.sign_in('e1');
select public.admin_set_article_status(pg_temp.article('lathe-guide'), 'publish');
select pg_temp.sign_out();
select is((select count(*) from storage.objects where bucket_id = 'article-images'), 1::bigint, 'and public with the article');

-- Views
select public.record_page_view('10000000-0000-4000-8000-0000000000f1', '/insights/lathe-guide');
select public.record_page_view('10000000-0000-4000-8000-0000000000f1', '/machines/test-a-approved');
select public.record_page_view('10000000-0000-4000-8000-0000000000f2', '/insights/lathe-guide');
select public.record_page_view('10000000-0000-4000-8000-0000000000f2', '/insights/still-empty');
select throws_ok($$select * from public.admin_article_views(current_date, current_date)$$, '42501', null, 'visitors cannot read the figures');
select pg_temp.sign_in('e1');
select results_eq($$select title, views, visits, opened_machine, opened_quote from public.admin_article_views(current_date - 1, current_date + 1)
  where id = pg_temp.article('lathe-guide')$$, $$values ('Buying a lathe', 2, 2, 1, 0)$$, 'views and what people did next');

-- Search text
select lives_ok($$update public.listings set seo_title = 'Good title' where slug = 'test-a-draft'$$, 'an admin sets the search title of a listing');
select lives_ok($$update public.organizations set seo_description = 'About A' where slug = 'test-a'$$, 'of a supplier');
select lives_ok($$update public.categories set seo_title = 'Category' where slug = 'test-category'$$, 'and of a category');
select throws_ok($$update public.listings set seo_title = repeat('x', 71) where slug = 'test-a-draft'$$, '23514', null, 'within the limit');
select pg_temp.sign_in('a1');
select throws_ok($$update public.listings set seo_title = 'Best in the world' where slug = 'test-a-draft'$$, '42501', 'Only an administrator can set the search text', 'a supplier cannot');
select throws_ok($$update public.organizations set seo_description = null where slug = 'test-a'$$, '42501', null, 'not for the company either');
select lives_ok($$update public.listings set title = 'New title' where slug = 'test-a-draft'$$, 'and still edits the rest');

select * from finish();
rollback;
