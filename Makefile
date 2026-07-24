NAMESPACE ?= ecommerce

.PHONY: build-images k8s-apply k8s-delete k8s-apply-autoscaling k8s-delete-autoscaling

build-images:
	docker build -t user-service:v1 user-service
	docker build -t product-service:v1 product-service
	docker build -t payment-service:v1 payment-service
	docker build -t order-service:v1 order-service

k8s-apply:
	kubectl apply -f k8s/namespace.yaml
	kubectl apply -f k8s/shared/
	kubectl apply -f k8s/database/
	kubectl apply -f k8s/user/
	kubectl apply -f k8s/product/
	kubectl apply -f k8s/payment/
	kubectl apply -f k8s/order/

k8s-apply-autoscaling:
	kubectl apply -f k8s/product/configmap.yaml
	kubectl apply -f k8s/product/deployment.yaml
	kubectl apply -f k8s/product/service.yaml
	kubectl apply -f k8s/product/hpa.yaml
	kubectl apply -f k8s/product/load-generator.yaml

k8s-delete-autoscaling:
	kubectl delete -f k8s/product/load-generator.yaml --ignore-not-found=true
	kubectl delete -f k8s/product/hpa.yaml --ignore-not-found=true

k8s-delete:
	kubectl delete namespace $(NAMESPACE) --ignore-not-found=true
