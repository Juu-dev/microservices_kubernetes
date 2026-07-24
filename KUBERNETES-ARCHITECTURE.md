# Cấu Trúc Kubernetes Trong Project

![Sơ đồ cấu trúc Kubernetes](img.png)

## Giải thích thành phần

- `Namespace ecommerce`
  - Là không gian logic để gom toàn bộ resource của lab vào cùng một chỗ, tránh lẫn với ứng dụng khác.

- `Deployment`
  - Mỗi service ứng dụng có một `Deployment` để Kubernetes giữ đúng số lượng pod mong muốn.
  - Trong repo hiện tại, `user-service`, `product-service`, `payment-service`, `order-service` đều chạy `2 replicas`.
  - Bốn PostgreSQL cũng được deploy riêng, mỗi cái `1 replica`.

- `Pod`
  - Là nơi container thực sự chạy.
  - Ví dụ `order-service` sẽ có 2 pod phía sau service `order-service`.

- `Service` kiểu `ClusterIP`
  - Là lớp ổn định để pod khác gọi tới bằng tên DNS thay vì IP pod.
  - Ví dụ `user-service`, `product-service`, `payment-service`, `order-service`.
  - Đây là phần tạo ra DNS nội bộ như `http://user-service:3000`.

- `DNS nội bộ Kubernetes`
  - `order-service` không gọi trực tiếp IP pod.
  - Nó gọi qua tên service:
    - `http://user-service:3000`
    - `http://product-service:3000`
    - `http://payment-service:3000`
  - Nhờ vậy khi pod bị thay mới hoặc scale lên xuống, ứng dụng vẫn gọi được bình thường.

- `ConfigMap`
  - Chứa cấu hình không nhạy cảm như `PORT`, `DB_HOST`, `USER_SERVICE_URL`.
  - Ví dụ `order-service` lấy URL các service khác từ `ConfigMap`, không hard-code trong code.

- `Secret`
  - Chứa dữ liệu nhạy cảm như `POSTGRES_USER`, `POSTGRES_PASSWORD`, `JWT_SECRET`.
  - Các pod ứng dụng và PostgreSQL đều đọc từ đây.

- `PostgreSQL` riêng cho từng service
  - Đây là điểm rất đúng tinh thần microservices.
  - `user-service` chỉ dùng `postgres-user`
  - `product-service` chỉ dùng `postgres-product`
  - `order-service` chỉ dùng `postgres-order`
  - `payment-service` chỉ dùng `postgres-payment`

- `PersistentVolumeClaim`
  - Gắn storage cho từng database để dữ liệu không mất khi pod PostgreSQL bị tạo lại.

## Luồng chạy chính

1. Client gọi vào `order-service`.
2. `order-service` query DB của chính nó là `postgres-order`.
3. Đồng thời nó gọi sang `user-service`, `product-service`, `payment-service` qua DNS nội bộ Kubernetes.
4. Mỗi service còn lại chỉ đọc hoặc ghi vào database riêng của chính nó.
5. Kubernetes `Service` sẽ tự cân bằng request tới các pod tương ứng.

## Liên kết với repo hiện tại

- DNS service-to-service nằm ở [k8s/order/configmap.yaml](./k8s/order/configmap.yaml)
- Định nghĩa `Service` cho `user-service` nằm ở [k8s/user/service.yaml](./k8s/user/service.yaml)
- `order-service` gọi các service khác trong [order-service/src/index.js](./order-service/src/index.js)
- Namespace nằm ở [k8s/namespace.yaml](./k8s/namespace.yaml)

## Bổ sung sau Lab 5

Sau Lab 5, kiến trúc Kubernetes của project có thêm lớp autoscaling cho `product-service`:

- `Metrics Server` cung cấp dữ liệu CPU cho HPA
- `HorizontalPodAutoscaler` theo dõi CPU trung bình của `product-service`
- `product-service` có thêm `resources.requests.cpu` để HPA tính toán chính xác

Các file liên quan:

- [k8s/product/deployment.yaml](./k8s/product/deployment.yaml)
- [k8s/product/hpa.yaml](./k8s/product/hpa.yaml)
- [LAB5-AUTOSCALING.md](./LAB5-AUTOSCALING.md)
