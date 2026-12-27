"""Chấm điểm LLM / agent theo bộ đề: text-to-SQL (BIRD Mini-Dev) và mua sắm (ShoppingBench).

bird.py      đọc testcase BIRD Mini-Dev, ghim theo SHA-256
datasets.py  các bộ đề và testcase của từng bộ (collection scoring_datasets)
executor.py  chạy SQL trên container BIRD bằng role chỉ đọc, trả giá trị gốc
metrics.py   công thức EX / Soft F1 / R-VES theo script gốc của BIRD
grader.py    ghép ba phần trên: chấm một câu SQL, đo R-VES
shopping.py  bộ đề mua sắm: đọc testcase, catalog, chấm một câu
worker.py    chạy nền từng câu: gọi LLM, chấm, lưu; tạm dừng khi hết hạn mức
runs.py      tạo run, đọc kết quả và lịch sử, dừng / chạy tiếp
report.py    báo cáo Excel / Markdown của một run

Database BIRD: `docker compose -f scoring/docker-compose.yml up -d --wait`.
"""
