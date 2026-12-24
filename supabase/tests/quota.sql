begin;
select plan(4);

select ok(public.take_quota('test-key', 2, interval '1 hour'), 'first use is allowed');
select ok(public.take_quota('test-key', 2, interval '1 hour'), 'second use is allowed');
select ok(not public.take_quota('test-key', 2, interval '1 hour'), 'third use is refused');
select is((select count from public.quota where key = 'test-key'), 2, 'a refused use is not counted');

select * from finish();
rollback;
