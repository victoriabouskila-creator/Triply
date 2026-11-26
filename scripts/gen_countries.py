import pycountry, gettext, pycountry_convert as pc, sys
fr = gettext.translation('iso3166-1', pycountry.LOCALES_DIR, languages=['fr'])
M = {'EU':'europe','AS':'asia','AF':'africa','NA':'north_america','SA':'south_america','OC':'oceania','AN':'antarctica'}
OVR = {'AQ':'AN','TF':'AN','BV':'AN','HM':'AN','GS':'AN','EH':'AF','TL':'AS','SX':'NA','VA':'EU','PN':'OC','UM':'OC','BQ':'NA','CW':'NA','XK':'EU'}
rows=[]
for c in sorted(pycountry.countries, key=lambda c: c.alpha_2):
    code=c.alpha_2
    try: cont = OVR.get(code) or pc.country_alpha2_to_continent_code(code)
    except Exception: print('MISSING', code, c.name, file=sys.stderr); continue
    name=fr.gettext(c.name).replace("'", "''")
    rows.append(f"  ('{code}', '{name}', '{M[cont]}')")
print("-- Généré par scripts/gen_countries.py (ISO 3166-1, noms FR, continent).")
print("insert into public.countries (code, name_fr, continent) values")
print(",\n".join(rows))
print("on conflict (code) do update set name_fr = excluded.name_fr, continent = excluded.continent;")
