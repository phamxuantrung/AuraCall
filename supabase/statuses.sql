begin;
alter table customers drop constraint if exists customers_lead_status_check;
alter table customers add constraint customers_lead_status_check check(lead_status in ('Chưa gọi','Đang gọi','Khách nóng - Hẹn tư vấn','Khách nóng - Xin Zalo','Cần gọi lại','Từ chối / Sai số','Máy bận (gọi thất bại)','Không có nhu cầu'));
create or replace function begin_call(cid uuid, manual boolean default false) returns uuid language plpgsql as $$
declare lid uuid;
begin
 update customers set lead_status='Đang gọi',call_count=call_count+1,last_call_at=now()
 where id=cid and consent and (lead_status in ('Chưa gọi','Cần gọi lại','Máy bận (gọi thất bại)') or (manual and lead_status like 'Khách nóng%'));
 if not found then raise exception 'ineligible'; end if;
 insert into call_logs(customer_id) values(cid) returning id into lid;
 return lid;
end $$;
create or replace function finish_call(sid text,outcome text,seconds int,body text,summary text,action text,audio text)
returns boolean language plpgsql as $$
declare cid uuid;
begin
 update call_logs set call_outcome=outcome,duration=seconds,transcript=body,ai_summary=summary,next_action=action,recording_url=audio
 where call_sid=sid and call_outcome is null returning customer_id into cid;
 if not found then return exists(select from call_logs where call_sid=sid); end if;
 update customers set lead_status=outcome,consent=consent and outcome not in ('Từ chối / Sai số','Không có nhu cầu') where id=cid;
 return true;
end $$;

commit;
