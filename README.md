# Hisaab Kitaab

Salary ko dabbon mein baantein, kharche likhein, aur hafte aur mahine ka hisaab dekhein. Phone aur laptop dono par chalti hai.

## Phone par lagana
- **iPhone:** Safari mein link kholein, Share, phir "Add to Home Screen".
- **Android:** Chrome mein link kholein, teen dots, phir "Add to Home screen".

## Files
| File | Kaam |
|---|---|
| `index.html`, `style.css`, `app.js` | Screens, design aur hisaab |
| `store.js` | Data save karna aur Supabase se sync |
| `scene.js` | 3D meter aur gol chart (Three.js) |
| `config.js` | Supabase ka URL aur public key |
| `supabase/schema.sql` | Database ki tables aur security rules |
| `sw.js` | Offline chalane ke liye |

## Supabase dobara set karna ho
1. supabase.com par free project banayein.
2. SQL Editor mein `supabase/schema.sql` chalayein.
3. Authentication, URL Configuration mein Site URL par app ka link likhein.
4. Project URL aur publishable (anon) key `config.js` mein likhein. **Secret ya service_role key kabhi yahan na likhein.**

`config.js` khaali ho to app sirf usi device par data rakhti hai.

## Laptop par chalana
Is folder mein `python -m http.server 8000`, phir `http://localhost:8000`.
