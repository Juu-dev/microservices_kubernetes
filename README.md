# Microservices Kubernetes Lab

Project nay hien thuc bai lab microservices Kubernetes voi 4 service Node.js Express va 4 PostgreSQL rieng biet:

- `user-service`
- `product-service`
- `payment-service`
- `order-service`

Muc tieu cua lab:

- Deploy nhieu microservices vao Kubernetes
- Hieu service discovery bang DNS noi bo
- Tach database cho tung service
- Su dung `ConfigMap` va `Secret` dung cach
- Debug cac loi pho bien trong qua trinh van hanh
- Thuc hanh scale va rolling update

## Kien truc

```text
Order Service
  |--> User Service ------> PostgreSQL User
  |--> Product Service ---> PostgreSQL Product
  |--> Payment Service ---> PostgreSQL Payment
  |
  +-----------------------> PostgreSQL Order
```

Tat ca giao tiep giua cac service deu su dung ten `Service` cua Kubernetes, khong hard-code IP.

## Cau truc project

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

## Cong nghe

- Node.js 20
- Express
- PostgreSQL
- Kubernetes `Namespace`, `Deployment`, `Service`, `ConfigMap`, `Secret`, `PersistentVolumeClaim`

## Endpoint chinh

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

Moi response deu co `hostname` de ban quan sat Pod nao dang phuc vu request khi scale.

## Phan 1. Chuan bi Kubernetes

Tao namespace:

```bash
kubectl apply -f k8s/namespace.yaml
kubectl get ns
kubectl config set-context --current --namespace=ecommerce
```

## Phan 2. Build image

Build tung service:

```bash
make build-images
```

Neu ban dung `kind`, can nap image vao cluster:

```bash
kind load docker-image user-service:v1 product-service:v1 payment-service:v1 order-service:v1
```

Neu ban dung Minikube, co the chay:

```bash
eval $(minikube docker-env)
make build-images
```

## Phan 3. Deploy database va application

Apply toan bo manifest:

```bash
make k8s-apply
```

Kiem tra:

```bash
kubectl get pods -n ecommerce
kubectl get svc -n ecommerce
kubectl get pvc -n ecommerce
```

## Phan 4. Kiem tra DNS noi bo

Tim pod cua `order-service`:

```bash
kubectl get pods -l app=order-service -n ecommerce
```

Exec vao pod:

```bash
kubectl exec -it <order-pod> -n ecommerce -- sh
```

Thu goi health check giua cac service:

```bash
curl http://user-service:3000/health
curl http://product-service:3000/health
curl http://payment-service:3000/health
```

## Phan 5. Kiem thu tich hop

Port-forward `order-service`:

```bash
kubectl port-forward svc/order-service 3000:3000 -n ecommerce
```

Tao order moi:

```bash
curl -X POST http://localhost:3000/orders \
  -H 'Content-Type: application/json' \
  -d '{"userId":5,"productId":10}'
```

Doc lai order va kiem tra dependency:

```bash
curl http://localhost:3000/orders/1
curl http://localhost:3000/orders/2
```

Khi `order-service` hoat dong dung, no se:

1. Goi `user-service`
2. Goi `product-service`
3. Goi `payment-service`
4. Luu order vao `postgres-order`

## Phan 6. ConfigMap va Secret

ConfigMap cho moi service nam trong:

- `k8s/user/configmap.yaml`
- `k8s/product/configmap.yaml`
- `k8s/payment/configmap.yaml`
- `k8s/order/configmap.yaml`

Secret dung chung:

- `k8s/shared/platform-secret.yaml`

Gia tri dang duoc inject vao Pod thong qua `envFrom` va `secretKeyRef`.

## Phan 7. Scale

Scale `product-service` len 5 replicas:

```bash
kubectl scale deployment product-service --replicas=5 -n ecommerce
kubectl get pods -l app=product-service -n ecommerce
```

Goi nhieu lan:

```bash
kubectl port-forward svc/product-service 3001:3000 -n ecommerce
curl http://localhost:3001/products
```

Quan sat truong `hostname` thay doi de thay Service dang phan phoi request giua cac Pod.

## Phan 8. Rolling update

Build image moi:

```bash
docker build -t product-service:v2 product-service
```

Cap nhat deployment:

```bash
kubectl set image deployment/product-service product-service=product-service:v2 -n ecommerce
kubectl rollout status deployment/product-service -n ecommerce
kubectl get pods -w -n ecommerce
```

## Phan 9. Debug

### Loi 1. Sai ten Service

Mo `k8s/order/configmap.yaml`, doi `USER_SERVICE_URL` thanh `http://user-servic:3000`, apply lai va quan sat:

```bash
kubectl logs deployment/order-service -n ecommerce
kubectl exec -it <order-pod> -n ecommerce -- sh
curl http://user-servic:3000/health
```

Sau do sua lai dung `user-service`.

### Loi 2. Sai mat khau PostgreSQL

Thay doi `POSTGRES_PASSWORD` trong `k8s/shared/platform-secret.yaml`, apply lai:

```bash
kubectl apply -f k8s/shared/platform-secret.yaml
kubectl rollout restart deployment/user-service -n ecommerce
kubectl logs deployment/user-service -n ecommerce
```

### Loi 3. Service selector sai

Thu doi `selector.app` trong `k8s/user/service.yaml`, sau do kiem tra:

```bash
kubectl get endpoints user-service -n ecommerce
kubectl describe svc user-service -n ecommerce
```

### Loi 4. Image khong ton tai

Sua `image` trong mot deployment thanh tag sai, sau do:

```bash
kubectl describe pod <pod-name> -n ecommerce
```

Ban se thay trang thai `ImagePullBackOff`.

## Phan 10. Don dep

```bash
make k8s-delete
```

## Ghi chu

- Manifest dang dung `imagePullPolicy: IfNotPresent` de thuan tien cho local cluster.
- Secret trong repo chi phuc vu muc dich hoc tap. Khong nen commit secret that trong moi truong thuc te.
- Minh chua chay `kubectl apply` va `docker build` trong moi truong nay, vi workspace hien khong co ket noi toi cluster hay registry.
