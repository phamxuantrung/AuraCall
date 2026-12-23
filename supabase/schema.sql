create table customers(
 id uuid primary key default gen_random_uuid(), name text not null, phone text unique not null check(phone ~ '^\+84[35789][0-9]{8}$'),
 age_group text, family_status text, note text, consent boolean not null default false,
 lead_status text not null default 'Chưa gọi' check(lead_status in ('Chưa gọi','Đang gọi','Khách nóng - Hẹn tư vấn','Khách nóng - Xin Zalo','Cần gọi lại','Từ chối / Sai số','Máy bận (gọi thất bại)','Không có nhu cầu')),
 call_count integer default 0 not null,last_call_at timestamptz,created_at timestamptz default now());
create table call_logs(
 id uuid primary key default gen_random_uuid(),customer_id uuid references customers not null,
 call_sid text unique,duration int,call_outcome text,recording_url text,transcript text,ai_summary text,next_action text,created_at timestamptz default now());
create unique index one_call on call_logs ((true)) where call_outcome is null;
create table ai_configs(
 id int primary key default 1 check(id=1),agent_name text,voice_id text,first_message text,system_prompt text,
 stability real,similarity_boost real,speed real,is_active boolean default false, documents jsonb default '[]');
alter table customers enable row level security;
alter table call_logs enable row level security;
alter table ai_configs enable row level security;
revoke all on customers,call_logs,ai_configs from anon,authenticated;
insert into storage.buckets(id,name,public) values('training-files','training-files',false) on conflict do nothing;

create function begin_call(cid uuid, manual boolean default false) returns uuid language plpgsql as $$
declare lid uuid;
begin
 update customers set lead_status='Đang gọi',call_count=call_count+1,last_call_at=now()
 where id=cid and consent and (lead_status in ('Chưa gọi','Cần gọi lại','Máy bận (gọi thất bại)') or (manual and lead_status like 'Khách nóng%'));
 if not found then raise exception 'ineligible'; end if;
 insert into call_logs(customer_id) values(cid) returning id into lid;
 return lid;
end $$;
create function finish_call(sid text,outcome text,seconds int,body text,summary text,action text,audio text)
returns boolean language plpgsql as $$
declare cid uuid;
begin
 update call_logs set call_outcome=outcome,duration=seconds,transcript=body,ai_summary=summary,next_action=action,recording_url=audio
 where call_sid=sid and call_outcome is null returning customer_id into cid;
 if not found then return exists(select from call_logs where call_sid=sid); end if;
 update customers set lead_status=outcome,consent=consent and outcome not in ('Từ chối / Sai số','Không có nhu cầu') where id=cid;
 return true;
end $$;
revoke execute on function begin_call(uuid,boolean),finish_call(text,text,int,text,text,text,text) from public,anon,authenticated;
grant execute on function begin_call(uuid,boolean),finish_call(text,text,int,text,text,text,text) to service_role;

