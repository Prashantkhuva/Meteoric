alter table sent_emails
  add column if not exists reply_to text;
