Upload một file không có nghĩa là AI đã “học” được tài liệu đó.

Trong RAG, trước khi trả lời được câu hỏi đầu tiên, hệ thống cần chuẩn bị dữ liệu để tìm kiếm.

Video dưới đây mô tả hành trình của một file DOCX:

File gốc → sections → chunks → embedding vectors → knowledge index.

Ví dụ, với một chính sách nghỉ phép: hệ thống cần trích đúng văn bản, giữ những điều kiện liên quan trong chunk và lưu được nguồn. Nếu câu “được nghỉ 14 ngày” bị tách khỏi điều kiện áp dụng, chọn một LLM tốt hơn cũng không sửa được phần ngữ cảnh đã thiếu.

Ba điều nên làm từ đầu:

• Giữ file gốc để có thể xử lý lại khi đổi cách chia chunk hoặc model embedding.

• Chia chunk theo ranh giới nội dung; kiểm tra xem mỗi đoạn còn đủ ý, thay vì chỉ chọn một con số chunk_size.

• Lưu text và metadata nguồn cùng vector để truy xuất nội dung, dẫn nguồn và cập nhật tài liệu về sau.

Embedding tạo chỉ mục để tìm đoạn liên quan. Khi trả lời, LLM nhận phần văn bản được truy xuất; bước này không huấn luyện lại LLM.

Vì vậy, khi câu trả lời sai, hãy kiểm tra tài liệu đã biến thành những chunk nào trước khi sửa prompt.

Trong pipeline của bạn, bước nào khó kiểm soát chất lượng nhất: trích xuất văn bản, chia chunk hay tìm đúng đoạn?

#RAG #DocumentProcessing #Chunking #Embeddings #AIEngineering
