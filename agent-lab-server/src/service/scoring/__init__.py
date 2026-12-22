"""Chấm điểm text-to-SQL trên BIRD Mini-Dev (PostgreSQL).

bird.py      đọc testcase BIRD Mini-Dev, ghim theo SHA-256
datasets.py  các bộ đề và testcase của từng bộ (collection scoring_datasets)
executor.py  chạy SQL trên container BIRD bằng role chỉ đọc, trả giá trị gốc
metrics.py   công thức EX / Soft F1 / R-VES theo script gốc của BIRD
grader.py    ghép ba phần trên: chấm một câu, đo R-VES
worker.py    chạy nền từng câu: gọi LLM, chấm, lưu; tạm dừng khi hết hạn mức
runs.py      tạo run, đọc kết quả và lịch sử, dừng / chạy tiếp
report.py    báo cáo Excel / Markdown của một run

Database: `docker compose -f scoring/docker-compose.yml up -d --wait`.
"""
