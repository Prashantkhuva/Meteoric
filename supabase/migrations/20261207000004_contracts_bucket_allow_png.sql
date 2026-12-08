-- Contracts bucket also stores Meteoric's countersignature image (PNG).
update storage.buckets set allowed_mime_types = array['application/pdf', 'image/png'] where id = 'contracts';
