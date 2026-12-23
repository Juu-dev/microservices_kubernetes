# Microservices Kubernetes Lab

Project này hiện thực bài lab microservices Kubernetes với 4 service Node.js Express và 4 PostgreSQL riêng biệt:

- `user-service`
- `product-service`
- `payment-service`
- `order-service`

Mục tiêu của lab:

- Deploy nhiều microservices vào Kubernetes
- Hiểu service discovery bằng DNS nội bộ
- Tách database cho từng service
- Sử dụng `ConfigMap` và `Secret` đúng cách
- Debug các lỗi phổ biến trong quá trình vận hành
- Thực hành scale và rolling update

## Kiến trúc

```text
Order Service
  |--> User Service ------> PostgreSQL User
  |--> Product Service ---> PostgreSQL Product
  |--> Payment Service ---> PostgreSQL Payment
  |
  +-----------------------> PostgreSQL Order
```

Tất cả giao tiếp giữa các service đều sử dụng tên `Service` của Kubernetes, không hard-code IP.

## Cấu trúc project

```text
microservices-kubernetes/
├── user-service/
├── product-service/
├── order-service/
├── payment-service/
├── k8s/
│   ├── namespace.yaml
│   ├── shared/
│   ├── user/
│   ├── product/
│   ├── order/
│   ├── payment/
│   └── database/
└── Makefile
```

## Công nghệ

- Node.js 20
- Express
- PostgreSQL
- Kubernetes `Namespace`, `Deployment`, `Service`, `ConfigMap`, `Secret`, `PersistentVolumeClaim`

## Endpoint chính

- `GET /health`
- `GET /users`
- `GET /users/:id`
- `GET /products`
- `GET /products/:id`
- `GET /payments`
- `GET /payments/:id`
- `POST /pay`
- `GET /orders`
- `GET /orders/:id`
- `POST /orders`

Mỗi response đều có `hostname` để bạn quan sát Pod nào đang phục vụ request khi scale.

## Tài liệu theo lab

- Lab 4: nội dung chính nằm ngay trong file này
- Lab 4 bổ sung sơ đồ: [KUBERNETES-ARCHITECTURE.md](./KUBERNETES-ARCHITECTURE.md)
- Lab 5 Autoscaling: [LAB5-AUTOSCALING.md](./LAB5-AUTOSCALING.md)

## Phần 1. Chuẩn bị Kubernetes

Tạo namespace:

```bash
kubectl apply -f k8s/namespace.yaml
kubectl get ns
kubectl config set-context --current --namespace=ecommerce
```

## Phần 2. Build image

Build từng service:

```bash
make build-images
```

Nếu bạn dùng `kind`, cần nạp image vào cluster:

```bash
kind load docker-image user-service:v1 product-service:v1 payment-service:v1 order-service:v1
```

Nếu bạn dùng Minikube, có thể chạy:

```bash
eval $(minikube docker-env)
make build-images
```

## Phần 3. Deploy database và application

Apply toàn bộ manifest:

```bash
make k8s-apply
```

Kiểm tra:

```bash
kubectl get pods -n ecommerce
kubectl get svc -n ecommerce
kubectl get pvc -n ecommerce
```

## Phần 4. Kiểm tra DNS nội bộ

Tìm pod của `order-service`:

```bash
kubectl get pods -l app=order-service -n ecommerce
```

Exec vào pod:

```bash
kubectl exec -it <order-pod> -n ecommerce -- sh
```

Thử gọi health check giữa các service:

```bash
curl http://user-service:3000/health
curl http://product-service:3000/health
curl http://payment-service:3000/health
```

## Phần 5. Kiểm thử tích hợp

Port-forward `order-service`:

```bash
kubectl port-forward svc/order-service 3000:3000 -n ecommerce
```

Tạo order mới:

```bash
curl -X POST http://localhost:3000/orders \
  -H 'Content-Type: application/json' \
  -d '{"userId":5,"productId":10}'
```

Đọc lại order và kiểm tra dependency:

```bash
curl http://localhost:3000/orders/1
curl http://localhost:3000/orders/2
```

Khi `order-service` hoạt động đúng, nó sẽ:

1. Gọi `user-service`
2. Gọi `product-service`
3. Gọi `payment-service`
4. Lưu order vào `postgres-order`

## Phần 6. ConfigMap và Secret

ConfigMap cho mỗi service nằm trong:

- `k8s/user/configmap.yaml`
- `k8s/product/configmap.yaml`
- `k8s/payment/configmap.yaml`
- `k8s/order/configmap.yaml`

Secret dùng chung:

- `k8s/shared/platform-secret.yaml`

Giá trị đang được inject vào Pod thông qua `envFrom` và `secretKeyRef`.

## Phần 7. Scale

Scale `product-service` lên 5 replicas:

```bash
kubectl scale deployment product-service --replicas=5 -n ecommerce
kubectl get pods -l app=product-service -n ecommerce
```

Gọi nhiều lần:

```bash
kubectl port-forward svc/product-service 3001:3000 -n ecommerce
curl http://localhost:3001/products
```

Quan sát trường `hostname` thay đổi để thấy Service đang phân phối request giữa các Pod.

## Phần 8. Rolling update

Build image mới:

```bash
docker build -t product-service:v2 product-service
```

Cập nhật deployment:

```bash
kubectl set image deployment/product-service product-service=product-service:v2 -n ecommerce
kubectl rollout status deployment/product-service -n ecommerce
kubectl get pods -w -n ecommerce
```

## Phần 9. Debug

### Lỗi 1. Sai tên Service

Mở `k8s/order/configmap.yaml`, đổi `USER_SERVICE_URL` thành `http://user-servic:3000`, apply lại và quan sát:

```bash
kubectl logs deployment/order-service -n ecommerce
kubectl exec -it <order-pod> -n ecommerce -- sh
curl http://user-servic:3000/health
```

Sau đó sửa lại đúng `user-service`.

### Lỗi 2. Sai mật khẩu PostgreSQL

Thay đổi `POSTGRES_PASSWORD` trong `k8s/shared/platform-secret.yaml`, apply lại:

```bash
kubectl apply -f k8s/shared/platform-secret.yaml
kubectl rollout restart deployment/user-service -n ecommerce
kubectl logs deployment/user-service -n ecommerce
```

### Lỗi 3. Service selector sai

Thử đổi `selector.app` trong `k8s/user/service.yaml`, sau đó kiểm tra:

```bash
kubectl get endpoints user-service -n ecommerce
kubectl describe svc user-service -n ecommerce
```

### Lỗi 4. Image không tồn tại

Sửa `image` trong một deployment thành tag sai, sau đó:

```bash
kubectl describe pod <pod-name> -n ecommerce
```

Bạn sẽ thấy trạng thái `ImagePullBackOff`.

## Phần 10. Dọn dẹp

```bash
make k8s-delete
```

## Lab 5. Autoscaling hệ thống Microservices

Lab 5 đã được tích hợp tiếp trên project hiện tại, tập trung vào `product-service`.

Những phần đã được thêm:

- `resources.requests` và `resources.limits` cho `product-service`
- HPA tại [k8s/product/hpa.yaml](./k8s/product/hpa.yaml)
- Pod sinh tải mẫu tại [k8s/product/load-generator.yaml](./k8s/product/load-generator.yaml)
- Endpoint tạo tải CPU tại [product-service/src/index.js](./product-service/src/index.js)

Chạy nhanh Lab 5:

```bash
make k8s-apply-autoscaling
kubectl get hpa -n ecommerce
kubectl top pods -n ecommerce
```

Tài liệu chi tiết xem tại [LAB5-AUTOSCALING.md](./LAB5-AUTOSCALING.md).

## Ghi chú

- Manifest đang dùng `imagePullPolicy: IfNotPresent` để thuận tiện cho local cluster.
- Secret trong repo chỉ phục vụ mục đích học tập. Không nên commit secret thật trong môi trường thực tế.
- Mình chưa chạy `kubectl apply` và `docker build` trong môi trường này, vì workspace hiện không có kết nối tới cluster hay registry.


## Kiểm tra tổng kết

Sau khi hoàn thành, hãy tự trả lời các câu hỏi sau:

Tại sao HPA cần requests.cpu nhưng không bắt buộc limits.cpu?
HPA sử dụng dữ liệu CPU từ đâu?
Điều gì xảy ra nếu Metrics Server bị lỗi?
HPA quyết định tăng Pod dựa trên CPU trung bình của Deployment hay CPU của từng Pod?
Vì sao HPA không scale xuống ngay khi tải giảm?
Nếu product-service kết nối đến một cơ sở dữ liệu chỉ cho phép tối đa 20 kết nối, việc tăng lên 10 Pod có thể gây ra vấn đề gì và cần thiết kế ứng dụng như thế nào để tránh?

## Kết quả mong đợi

Kết thúc Lab 5, hệ thống microservices từ Lab 4 sẽ được nâng cấp với khả năng tự mở rộng:

product-service có cấu hình requests và limits phù hợp.
Metrics Server thu thập và cung cấp số liệu tài nguyên.
HPA tự động tăng số Pod khi CPU trung bình vượt ngưỡng 70%.
HPA tự động giảm số Pod khi tải giảm.
Bạn biết cách quan sát bằng kubectl top, kubectl get hpa, kubectl describe hpa và xử lý các lỗi phổ biến khi autoscaling không hoạt động.
