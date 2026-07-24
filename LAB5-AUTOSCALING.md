# Lab 5: Autoscaling Hệ Thống Microservices

Lab này tiếp tục trên nền Lab 4. Thay vì tạo ứng dụng mới, chúng ta nâng cấp `product-service` để Kubernetes có thể tự động mở rộng số pod khi CPU tăng cao và giảm bớt khi tải hạ xuống.

## Mục tiêu

Sau khi hoàn thành, bạn sẽ thực hành được:

- `resources.requests` và `resources.limits`
- `Metrics Server`
- `HorizontalPodAutoscaler (HPA)`
- `kubectl top`
- Sinh tải để kích hoạt autoscaling
- Quan sát scale up, scale down và debug lỗi thường gặp

## Những gì đã được thêm vào project

### 1. Resource requests và limits cho `product-service`

File: [k8s/product/deployment.yaml](./k8s/product/deployment.yaml)

`product-service` đã được bổ sung:

- `requests.cpu: 200m`
- `requests.memory: 256Mi`
- `limits.cpu: 500m`
- `limits.memory: 512Mi`

Ý nghĩa:

- `requests` giúp scheduler biết pod cần tối thiểu bao nhiêu tài nguyên.
- HPA dựa vào `requests.cpu` để tính phần trăm sử dụng CPU hiện tại.
- `limits` giúp chặn việc một pod dùng quá mức tài nguyên đã định.

### 2. HPA cho `product-service`

File: [k8s/product/hpa.yaml](./k8s/product/hpa.yaml)

Cấu hình hiện tại:

- `minReplicas: 2`
- `maxReplicas: 10`
- `averageUtilization: 70`

Ngoài ra, HPA còn có `behavior`:

- `scaleUp` phản ứng nhanh hơn khi CPU tăng
- `scaleDown` chờ `300` giây để tránh flapping

### 3. Endpoint tạo tải CPU

File: [product-service/src/index.js](./product-service/src/index.js)

Đã thêm endpoint:

- `GET /products-load?loops=200`

Endpoint này vừa đọc dữ liệu, vừa thực hiện một lượng tính toán CPU nhỏ để bạn dễ tạo tải trong môi trường lab. Điều này giúp HPA dễ thấy CPU tăng hơn so với chỉ gọi endpoint đọc dữ liệu đơn giản.

### 4. Pod sinh tải mẫu

File: [k8s/product/load-generator.yaml](./k8s/product/load-generator.yaml)

Pod này dùng `busybox` để liên tục gọi:

```text
http://product-service:3000/products-load?loops=200
```

Bạn có thể apply file này để sinh tải từ ngay bên trong cluster.

## Kiến trúc autoscaling sau khi hoàn thành

```text
User / benchmark tool
        |
        v
product-service (Service)
        |
        v
product-service (Deployment)
   |        |        |
  Pod1     Pod2     Pod3...
        ^
        |
       HPA
        |
        v
 Metrics Server
```

## Cách chạy Lab 5

### Bước 1. Kiểm tra Metrics Server

Nếu dùng Minikube:

```bash
minikube addons enable metrics-server
```

Kiểm tra:

```bash
kubectl get pods -n kube-system
kubectl top node
kubectl top pod -n ecommerce
```

Nếu `kubectl top` chưa có dữ liệu, hãy chờ khoảng 1 đến 2 phút.

### Bước 2. Apply lại `product-service` và HPA

```bash
kubectl apply -f k8s/product/configmap.yaml
kubectl apply -f k8s/product/deployment.yaml
kubectl apply -f k8s/product/service.yaml
kubectl apply -f k8s/product/hpa.yaml
kubectl rollout status deployment/product-service -n ecommerce
kubectl get hpa -n ecommerce
```

### Bước 3. Kiểm tra cấu hình tài nguyên

```bash
kubectl describe deployment product-service -n ecommerce
kubectl describe pod -l app=product-service -n ecommerce
```

Bạn cần nhìn thấy:

- `Requests: cpu=200m, memory=256Mi`
- `Limits: cpu=500m, memory=512Mi`

### Bước 4. Sinh tải

Cách nhanh nhất là tạo pod sinh tải:

```bash
kubectl apply -f k8s/product/load-generator.yaml
```

Hoặc tự vào một pod trong cluster:

```bash
kubectl run load-generator --image=busybox:1.36 --restart=Never -it -n ecommerce -- sh
```

Sau đó chạy:

```sh
while true
do
  wget -q -O- "http://product-service:3000/products-load?loops=200" >/dev/null
done
```

Nếu bạn muốn test từ máy local:

```bash
kubectl port-forward svc/product-service 3001:3000 -n ecommerce
hey -n 50000 -c 200 "http://localhost:3001/products-load?loops=200"
```

### Bước 5. Quan sát scale up

Mở các terminal khác nhau:

```bash
watch kubectl get hpa -n ecommerce
watch kubectl get pods -l app=product-service -n ecommerce
watch kubectl top pods -n ecommerce
```

Khi CPU trung bình vượt `70%`, HPA sẽ tăng số replica của `product-service`.

### Bước 6. Quan sát scale down

Dừng công cụ sinh tải và chờ vài phút. Do `scaleDown.stabilizationWindowSeconds` đang là `300`, HPA sẽ không giảm pod ngay lập tức. Đây là hành vi mong muốn để tránh tăng giảm liên tục.

## Debug các lỗi thường gặp

### 1. Thiếu `resources.requests.cpu`

Triệu chứng:

- `kubectl get hpa` hiện `unknown`
- hoặc báo `failed to get cpu utilization`

Nguyên nhân:

- HPA không thể tính tỷ lệ CPU nếu deployment không khai báo `requests.cpu`

### 2. Metrics Server không hoạt động

Triệu chứng:

```bash
kubectl top pod -n ecommerce
```

trả về:

```text
Metrics API not available
```

Kiểm tra:

```bash
kubectl get pods -n kube-system
kubectl logs -n kube-system deploy/metrics-server
```

### 3. `maxReplicas` quá thấp

Nếu bạn đặt:

```yaml
maxReplicas: 3
```

thì dù CPU tiếp tục tăng, số pod vẫn dừng lại ở `3`.

### 4. Endpoint tạo tải quá nhẹ

Nếu CPU tăng không đáng kể, hãy tăng:

- tham số `loops` trong URL
- hoặc giá trị `CPU_WORK_FACTOR` trong [k8s/product/configmap.yaml](./k8s/product/configmap.yaml)

## Câu hỏi tổng kết

- Vì sao HPA cần `requests.cpu` nhưng không bắt buộc `limits.cpu`?
- HPA lấy dữ liệu CPU từ đâu?
- Điều gì xảy ra nếu Metrics Server bị lỗi?
- HPA tính theo CPU trung bình của toàn Deployment hay từng Pod riêng lẻ?
- Vì sao HPA không scale down ngay khi tải giảm?
- Nếu database chỉ cho tối đa 20 kết nối, việc scale `product-service` lên 10 pod sẽ ảnh hưởng gì đến connection pool?

## Kết quả mong đợi

Sau Lab 5, repo này sẽ có:

- `product-service` sẵn sàng cho autoscaling dựa trên CPU
- manifest HPA riêng trong [k8s/product/hpa.yaml](./k8s/product/hpa.yaml)
- pod sinh tải mẫu để dễ quan sát autoscaling
- tài liệu hướng dẫn và debug cụ thể để bạn tự thực hành

## Dọn dẹp

```bash
kubectl delete -f k8s/product/load-generator.yaml --ignore-not-found=true
kubectl delete -f k8s/product/hpa.yaml --ignore-not-found=true
```
