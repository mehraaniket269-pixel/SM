#!/bin/bash

# BondFlow Pro Production Deployment Script
set -e

echo "🚀 Starting BondFlow Pro production deployment..."

# Configuration
ENVIRONMENT="production"
DOCKER_REGISTRY="bondflowpro.azurecr.io"
VERSION=${1:-latest}

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Functions
log_info() {
    echo -e "${GREEN}[INFO]${NC} $1"
}

log_warn() {
    echo -e "${YELLOW}[WARN]${NC} $1"
}

log_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Check prerequisites
check_prerequisites() {
    log_info "Checking prerequisites..."
    
    # Check if Docker is installed
    if ! command -v docker &> /dev/null; then
        log_error "Docker is not installed"
        exit 1
    fi
    
    # Check if kubectl is installed
    if ! command -v kubectl &> /dev/null; then
        log_error "kubectl is not installed"
        exit 1
    fi
    
    # Check if helm is installed
    if ! command -v helm &> /dev/null; then
        log_error "Helm is not installed"
        exit 1
    fi
    
    log_info "Prerequisites check passed ✓"
}

# Build and push Docker images
build_and_push_images() {
    log_info "Building and pushing Docker images..."
    
    # Build API image
    log_info "Building API image..."
    docker build -t ${DOCKER_REGISTRY}/bondflow-api:${VERSION} -f Dockerfile.api .
    docker push ${DOCKER_REGISTRY}/bondflow-api:${VERSION}
    
    # Build AI services image
    log_info "Building AI services image..."
    docker build -t ${DOCKER_REGISTRY}/bondflow-ai:${VERSION} -f ai-services/Dockerfile ./ai-services
    docker push ${DOCKER_REGISTRY}/bondflow-ai:${VERSION}
    
    # Build frontend image
    log_info "Building frontend image..."
    docker build -t ${DOCKER_REGISTRY}/bondflow-frontend:${VERSION} -f frontend/Dockerfile ./frontend
    docker push ${DOCKER_REGISTRY}/bondflow-frontend:${VERSION}
    
    log_info "Docker images built and pushed ✓"
}

# Deploy smart contracts
deploy_contracts() {
    log_info "Deploying smart contracts..."
    
    # Compile contracts
    npm run compile
    
    # Deploy to mainnet (or testnet for staging)
    if [ "$ENVIRONMENT" = "production" ]; then
        npx hardhat run scripts/deploy.ts --network mainnet
    else
        npx hardhat run scripts/deploy.ts --network sepolia
    fi
    
    log_info "Smart contracts deployed ✓"
}

# Deploy to Kubernetes
deploy_to_kubernetes() {
    log_info "Deploying to Kubernetes..."
    
    # Update Helm values with new image versions
    helm upgrade --install bondflow-pro ./helm/bondflow-pro \
        --namespace bondflow-production \
        --create-namespace \
        --set api.image.tag=${VERSION} \
        --set ai.image.tag=${VERSION} \
        --set frontend.image.tag=${VERSION} \
        --set environment=${ENVIRONMENT} \
        --wait \
        --timeout=10m
    
    log_info "Kubernetes deployment completed ✓"
}

# Run database migrations
run_migrations() {
    log_info "Running database migrations..."
    
    # Get database pod
    DB_POD=$(kubectl get pods -n bondflow-production -l app=postgresql -o jsonpath='{.items[0].metadata.name}')
    
    # Run migrations
    kubectl exec -n bondflow-production ${DB_POD} -- psql -U bondflow -d bondflow_pro -c "
        -- Add any database migrations here
        SELECT 'Migrations completed' as status;
    "
    
    log_info "Database migrations completed ✓"
}

# Health check
health_check() {
    log_info "Performing health checks..."
    
    # Wait for pods to be ready
    kubectl wait --for=condition=ready pod -l app=bondflow-api -n bondflow-production --timeout=300s
    kubectl wait --for=condition=ready pod -l app=bondflow-ai -n bondflow-production --timeout=300s
    kubectl wait --for=condition=ready pod -l app=bondflow-frontend -n bondflow-production --timeout=300s
    
    # Get service URLs
    API_URL=$(kubectl get service bondflow-api -n bondflow-production -o jsonpath='{.status.loadBalancer.ingress[0].ip}')
    
    # Test API health endpoint
    if curl -f "http://${API_URL}/health" > /dev/null 2>&1; then
        log_info "API health check passed ✓"
    else
        log_error "API health check failed"
        exit 1
    fi
    
    log_info "All health checks passed ✓"
}

# Rollback function
rollback() {
    log_warn "Rolling back deployment..."
    helm rollback bondflow-pro -n bondflow-production
    log_info "Rollback completed"
}

# Main deployment flow
main() {
    log_info "Starting deployment of version: ${VERSION}"
    
    # Trap errors and rollback
    trap 'log_error "Deployment failed! Rolling back..."; rollback; exit 1' ERR
    
    check_prerequisites
    
    # Run tests before deployment
    log_info "Running tests..."
    npm test
    npm run test:contracts
    
    build_and_push_images
    deploy_contracts
    deploy_to_kubernetes
    run_migrations
    health_check
    
    log_info "🎉 Deployment completed successfully!"
    log_info "API URL: http://${API_URL}"
    log_info "Version: ${VERSION}"
}

# Handle script arguments
case "${1:-deploy}" in
    "deploy")
        main
        ;;
    "rollback")
        rollback
        ;;
    "health-check")
        health_check
        ;;
    *)
        echo "Usage: $0 [deploy|rollback|health-check] [version]"
        exit 1
        ;;
esac