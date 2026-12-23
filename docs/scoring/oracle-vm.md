# Dựng database BIRD trên Oracle Cloud Always Free

Chạy đúng `agent-lab-server/scoring/docker-compose.yml` trên một VM ARM miễn phí của Oracle, để chấm điểm mà không cần bật Docker trên máy cá nhân. Không phải sửa code: bộ chấm vẫn nối tới `127.0.0.1:55433`, qua SSH tunnel hoặc ngay trên VM.

Số liệu kiểm tra ngày 2026-12-23. Hạn mức có thể đổi, xem [Always Free Resources](https://docs.oracle.com/iaas/Content/FreeTier/resourceref.htm) trước khi làm.

## 0. Cần biết trước

| | |
| :--- | :--- |
| Hạn mức free | Ampere A1: tổng **2 OCPU / 12 GB RAM** (1.500 OCPU giờ + 9.000 GB giờ mỗi tháng), chia tối đa 2 VM; 200 GB block volume (tính cả boot volume). Trong 30 ngày trial tạo được máy lớn hơn, nhưng hết trial mà còn vượt mức này thì mọi VM A1 bị tắt rồi xoá sau 30 ngày |
| Image BIRD | `3036197201/bird-mini-dev-postgresql:20261009` có bản `arm64`, chạy được trên A1 |
| Dung lượng | ~377 MB image nén; 11 DB sau khi nạp ~1,1 GB. Boot volume 50 GB mặc định là đủ |
| Bảo mật | **Không mở cổng Postgres ra Internet.** Compose chỉ bind `127.0.0.1:55433`; truy cập bằng SSH tunnel |
| Thu hồi VM idle | Oracle có thể stop VM Always Free nếu 7 ngày liền CPU (phân vị 95) < 20%; một số bản tài liệu thêm điều kiện mạng và RAM < 20% cho A1. DB chấm điểm thường idle nên dễ dính. Stop không xoá boot volume: vào Console bấm **Start** lại. Dữ liệu lấy từ image công khai nên mất cũng dựng lại được |

## 1. Tạo tài khoản

1. Đăng ký tại <https://www.oracle.com/cloud/free/>. Cần thẻ để xác minh; tài khoản Free Tier không bị trừ tiền nếu không nâng cấp.
2. **Home region** chọn một lần, không đổi được, và A1 free chỉ tạo được ở home region. Chọn region gần (ví dụ Singapore, Tokyo); region đông có thể hay báo hết máy.

## 2. Tạo VM

Tạo SSH key trên máy Windows (PowerShell):

```powershell
ssh-keygen -t ed25519 -f $HOME\.ssh\oracle_bird
```

Console → **Compute → Instances → Create instance**:

| Mục | Giá trị |
| :--- | :--- |
| Image | Canonical Ubuntu 24.04 (bản aarch64 đi kèm shape A1) |
| Shape | `VM.Standard.A1.Flex`. Chỉ DB: 1 OCPU / 6 GB. DB + API: 2 OCPU / 12 GB |
| Networking | Tạo VCN mới, subnet public, **Assign a public IPv4 address** |
| SSH keys | Paste nội dung `$HOME\.ssh\oracle_bird.pub` |
| Boot volume | Mặc định 50 GB |

Báo `Out of host capacity` thì đổi Availability Domain, giảm OCPU, hoặc thử lại sau. Security list mặc định chỉ mở cổng 22, giữ nguyên.

Ghi lại **Public IP** của VM, bên dưới gọi là `<IP>`.

## 3. Cài Docker trên VM

```powershell
ssh -i $HOME\.ssh\oracle_bird ubuntu@<IP>
```

Trong VM:

```bash
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh
sudo usermod -aG docker $USER
exit
```

SSH vào lại để nhóm `docker` có hiệu lực, rồi kiểm tra `docker compose version`.

## 4. Dựng database

Chỉ cần thư mục `scoring/`. Từ `agent-lab-server` trên máy Windows:

```powershell
scp -i $HOME\.ssh\oracle_bird -r scoring ubuntu@<IP>:~/
```

Trong VM:

```bash
docker compose -f scoring/docker-compose.yml up -d --wait
```

Lần đầu image tự nạp dump rồi chạy `readonly.sql`, mất vài phút; `--wait` đợi healthcheck báo xong. Kiểm tra:

```bash
# Đủ 11 DB BIRD
docker exec agent-lab-bird psql -U postgres -c "\l"
# Role chỉ đọc đọc được, nhưng không ghi được (lệnh thứ hai phải lỗi read-only)
docker exec agent-lab-bird psql -U bird_ro -d superhero -c "select count(*) from superhero;"
docker exec agent-lab-bird psql -U bird_ro -d superhero -c "create table t(i int);"
```

Mật khẩu `bird_admin` / `bird_ro` nằm công khai trong repo. Không sao khi cổng chỉ bind `127.0.0.1`; nếu sau này mở cổng ra ngoài thì phải đổi cả hai **trước** lần `up` đầu (sửa `scoring/docker-compose.yml` và `scoring/readonly.sql` trên VM) và đặt `SCORING_PG_URI` theo mật khẩu mới.

Container có `restart` mặc định là `no`. Muốn tự chạy lại khi VM khởi động lại, thêm `restart: unless-stopped` vào service `bird` trong bản trên VM.

## 5. Kết nối từ Studio

### Cách A: API chạy trên máy cá nhân (dev)

Mở SSH tunnel và để cửa sổ này chạy suốt lúc dùng:

```powershell
ssh -i $HOME\.ssh\oracle_bird -N -o ServerAliveInterval=60 -L 55433:127.0.0.1:55433 ubuntu@<IP>
```

`127.0.0.1:55433` trên máy cá nhân giờ trỏ tới DB trên VM, URI mặc định trong `executor.py` dùng được ngay, không cần sửa `.env`. Không chạy container BIRD local cùng lúc vì trùng cổng.

Truy vấn đi qua mạng nên thời gian đo bị cộng độ trễ, làm điểm R-VES nhiễu hơn. Dùng cách này để phát triển; số liệu chính thức nên chạy theo cách B.

### Cách B: API chạy chung VM

Triển khai `agent-lab-server` trên VM theo [hosting.md](../hosting.md#triển-khai-backend-trên-vps). API chạy trong container nên `127.0.0.1` là chính container API; cho nó vào chung mạng Docker với DB:

`agent-lab-server/docker-compose.override.yml` (chỉ trên VM):

```yaml
services:
  api:
    networks: [default, scoring]

networks:
  scoring:
    name: agent-lab-scoring_default  # mạng mặc định của project compose "agent-lab-scoring"
    external: true
```

Thêm vào `.env` trên VM:

```
SCORING_PG_URI=postgresql://bird_ro:bird_ro@agent-lab-bird:5432
```

Dựng DB (bước 4) trước, rồi `docker compose up -d --build` trong `agent-lab-server`.

## 6. Xác nhận

Chạy trong `agent-lab-server` trên máy cá nhân (cách A: tunnel đang mở):

```powershell
.venv\Scripts\python.exe scripts\test_scoring_db.py --host <IP>
```

```powershell
.venv\Scripts\python.exe scripts\test_scoring.py
```

Cả hai không gọi LLM và phải in `All passed`. Hãy `docker stop agent-lab-bird` trước, nếu không tunnel trùng cổng và script đang kiểm tra container local.

| Kiểm tra | Script | Nếu FAIL |
| :--- | :--- | :--- |
| Kết nối được | `test_scoring_db.py` | Mở lại tunnel; VM bị stop thì Start lại rồi `docker compose … up -d --wait` |
| Đủ 11 DB, đúng số bảng và số dòng | `test_scoring_db.py` | Nạp dump dở: `docker compose … down -v` trên VM rồi `up` lại |
| Role chỉ đọc, không có quyền quản trị, kể cả khi SQL tự tắt chế độ chỉ đọc | `test_scoring_db.py` | `SCORING_PG_URI` đang dùng `postgres` thay vì `bird_ro`, hoặc `readonly.sql` chưa chạy |
| Cổng 5432 và 55433 đóng với Internet, 22 mở | `test_scoring_db.py --host` | Xoá rule trong Security list; kiểm tra compose còn bind `127.0.0.1` |
| Độ trễ mỗi truy vấn (chỉ báo, không tính lỗi) | `test_scoring_db.py` | Trên 5 ms thì R-VES nhiễu, dùng cách B cho số liệu chính thức |
| Gold so với gold đạt 100% trên 500 câu | `test_scoring.py` | Xem câu bị liệt kê; thường là quá 30 giây vì VM yếu |

Cuối cùng mở `/scoring/new`: lỗi "database of this dataset is not running" phải hết, chấm thử vài câu.
