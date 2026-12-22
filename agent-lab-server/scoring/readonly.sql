-- Role chỉ đọc để chạy SQL của LLM, kèm ANALYZE để planner có thống kê sau khi nạp dump.
CREATE ROLE bird_ro LOGIN PASSWORD 'bird_ro' NOSUPERUSER NOCREATEDB NOCREATEROLE;
GRANT pg_read_all_data TO bird_ro;
ALTER ROLE bird_ro SET default_transaction_read_only = on;

-- PostgreSQL 14 cho mọi role tạo bảng trong schema public và bảng tạm: thu lại ở từng database.
\connect california_schools
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
REVOKE TEMPORARY ON DATABASE california_schools FROM PUBLIC;
ANALYZE;
\connect card_games
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
REVOKE TEMPORARY ON DATABASE card_games FROM PUBLIC;
ANALYZE;
\connect codebase_community
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
REVOKE TEMPORARY ON DATABASE codebase_community FROM PUBLIC;
ANALYZE;
\connect debit_card_specializing
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
REVOKE TEMPORARY ON DATABASE debit_card_specializing FROM PUBLIC;
ANALYZE;
\connect european_football_2
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
REVOKE TEMPORARY ON DATABASE european_football_2 FROM PUBLIC;
ANALYZE;
\connect financial
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
REVOKE TEMPORARY ON DATABASE financial FROM PUBLIC;
ANALYZE;
\connect formula_1
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
REVOKE TEMPORARY ON DATABASE formula_1 FROM PUBLIC;
ANALYZE;
\connect student_club
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
REVOKE TEMPORARY ON DATABASE student_club FROM PUBLIC;
ANALYZE;
\connect superhero
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
REVOKE TEMPORARY ON DATABASE superhero FROM PUBLIC;
ANALYZE;
\connect thrombosis_prediction
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
REVOKE TEMPORARY ON DATABASE thrombosis_prediction FROM PUBLIC;
ANALYZE;
\connect toxicology
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
REVOKE TEMPORARY ON DATABASE toxicology FROM PUBLIC;
ANALYZE;
