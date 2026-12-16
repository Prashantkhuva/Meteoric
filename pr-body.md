## Kya badla

- Admin page `/admin/search`: city aur business type ka form, aur recent searches ki list. Sirf superadmin aur admin ko dikhta hai.
- Form sirf `search_jobs` mein `pending` row insert karta hai. SerpAPI call web app se nahi hoti; Railway worker karta hai.
- Sidebar mein "Run lead search" link.
- Pure rules aur 10 tests (`tests/lead-hunter-search.test.mjs`).

## Verify kiya

- `npm test`: 125 pass, 0 fail (local).
- `npm run build`: pass, `/admin/search` route build mein hai.

## Abhi nahi hai

- Budget bar, max results aur force refresh ke inputs: migration 10 chahiye (draft `supabase/proposed/lead-hunter/10_*`, apply nahi hua).
- City autocomplete (Nominatim) aur cache prompt.
- Real SerpAPI test: kill switch ON hai, key rotate hone ke baad hi.
