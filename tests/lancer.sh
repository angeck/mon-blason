#!/bin/sh
# Lance les tests « vie de club » sur une base PostgreSQL locale de TEST (jamais sur Supabase).
# Prérequis : un serveur PostgreSQL 16 local ; PGHOST, PGPORT, PGUSER pointent dessus.
set -e
cd "$(dirname "$0")"
DB=${DB:-mb_vie_de_club}
psql -q -c "drop database if exists $DB" -c "create database $DB"
psql -q -d $DB -f prelude.sql
psql -q -v ON_ERROR_STOP=1 -d $DB -f ../supabase/schema.sql > /dev/null && psql -q -v ON_ERROR_STOP=1 -d $DB -f ../supabase/alpha_3_0_1.sql > /dev/null && psql -q -v ON_ERROR_STOP=1 -d $DB -f ../supabase/alpha_3_0_2.sql > /dev/null && psql -q -v ON_ERROR_STOP=1 -d $DB -f ../supabase/alpha_3_1.sql > /dev/null && psql -q -v ON_ERROR_STOP=1 -d $DB -f ../supabase/alpha_3_2.sql > /dev/null && psql -q -v ON_ERROR_STOP=1 -d $DB -f ../supabase/alpha_3_2_1.sql > /dev/null && psql -q -v ON_ERROR_STOP=1 -d $DB -f ../supabase/alpha_3_2_4.sql > /dev/null && psql -q -v ON_ERROR_STOP=1 -d $DB -f ../supabase/alpha_3_3.sql > /dev/null && psql -q -v ON_ERROR_STOP=1 -d $DB -f ../supabase/alpha_3_3_2.sql > /dev/null && psql -q -v ON_ERROR_STOP=1 -d $DB -f ../supabase/alpha_3_4.sql > /dev/null && psql -q -v ON_ERROR_STOP=1 -d $DB -f ../supabase/alpha_3_4_1.sql > /dev/null && psql -q -v ON_ERROR_STOP=1 -d $DB -f ../supabase/alpha_3_4_2.sql > /dev/null && psql -q -v ON_ERROR_STOP=1 -d $DB -f ../supabase/alpha_3_5_0.sql > /dev/null && psql -q -v ON_ERROR_STOP=1 -d $DB -f ../supabase/alpha_3_6_0.sql > /dev/null && psql -q -v ON_ERROR_STOP=1 -d $DB -f ../supabase/alpha_3_7_0.sql > /dev/null && psql -q -v ON_ERROR_STOP=1 -d $DB -f ../supabase/alpha_3_8_0.sql > /dev/null && psql -q -v ON_ERROR_STOP=1 -d $DB -f ../supabase/alpha_3_9_0.sql > /dev/null && psql -q -v ON_ERROR_STOP=1 -d $DB -f ../supabase/alpha_3_10_0.sql > /dev/null && psql -q -v ON_ERROR_STOP=1 -d $DB -f ../supabase/alpha_4_2_0.sql > /dev/null && psql -q -v ON_ERROR_STOP=1 -d $DB -f ../supabase/alpha_4_3_0.sql > /dev/null && psql -q -v ON_ERROR_STOP=1 -d $DB -f ../supabase/alpha_4_4_0.sql > /dev/null && psql -q -v ON_ERROR_STOP=1 -d $DB -f ../supabase/alpha_4_5_0.sql > /dev/null && psql -q -v ON_ERROR_STOP=1 -d $DB -f ../supabase/alpha_4_6_0.sql > /dev/null && psql -q -v ON_ERROR_STOP=1 -d $DB -f ../supabase/alpha_4_7_0.sql > /dev/null && psql -q -v ON_ERROR_STOP=1 -d $DB -f ../supabase/alpha_4_8_0.sql > /dev/null && psql -q -v ON_ERROR_STOP=1 -d $DB -f ../supabase/alpha_4_9_0.sql > /dev/null
python3 vie_de_club.py > /tmp/vie_de_club.sql
psql -q -d $DB -f /tmp/vie_de_club.sql 2>/dev/null | sed -n '/RAPPORT/,$p'
node import.test.mjs
python3 ecrans.py
node --experimental-strip-types --no-warnings envoi.test.mjs
node --experimental-strip-types --no-warnings ia.test.mjs
node --experimental-strip-types --no-warnings email.test.mjs
node --experimental-strip-types --no-warnings recommandation.test.mjs
node pdf.test.mjs
node dictee.test.mjs
node --experimental-strip-types --no-warnings vitrine.test.mjs
node --experimental-strip-types --no-warnings logo.test.mjs
python3 vitrine_ecrans.py
node --experimental-strip-types --no-warnings demande_test.test.mjs
