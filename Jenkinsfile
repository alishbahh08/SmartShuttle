pipeline {
  agent { label 'shuttle-docker' }
  triggers { pollSCM('* * * * *') }
  options { disableConcurrentBuilds(); timestamps(); timeout(time: 35, unit: 'MINUTES') }
  parameters {
    string(name: 'REGISTRY', defaultValue: 'smartshuttlealishba23.azurecr.io', description: 'ACR host, for example myregistry.azurecr.io')
    string(name: 'NAMESPACE', defaultValue: 'smartshuttle', description: 'AKS namespace')
    booleanParam(name: 'DEPLOY_TO_AZURE', defaultValue: true, description: 'Enable cloud publishing and deployment')
  }
  stages {
    stage('Build images') {
      steps {
        script {
          env.COMPOSE_PROJECT_NAME = "shuttle-ci-${env.BUILD_NUMBER}"
          def prefix = params.REGISTRY ? "${params.REGISTRY}/" : ''
          env.API_IMAGE = "${prefix}smartshuttle-api:${env.GIT_COMMIT}"
          env.WEB_IMAGE = "${prefix}smartshuttle-web:${env.GIT_COMMIT}"
          env.WEB_PORT = '0'
        }
        sh 'docker compose --profile test build api web test'
      }
    }
    stage('Run automated tests') {
      steps {
        sh 'docker compose --profile test up -d --no-build --wait mongo api web'
      sh 'docker compose --profile test run --rm --no-deps test'
      }
    }
    stage('Publish reviewed main') {
     when {
    allOf {
        expression { return env.BRANCH_NAME ? env.BRANCH_NAME == 'main' : ['origin/main', 'main'].contains(env.GIT_BRANCH) }
        expression { return params.DEPLOY_TO_AZURE }
    }
}
      steps {
        withCredentials([usernamePassword(credentialsId: 'shuttle-acr', usernameVariable: 'REGISTRY_USER', passwordVariable: 'REGISTRY_PASSWORD')]) {
          sh '''
            set +x
            test -n "$REGISTRY"
            export DOCKER_CONFIG="$(mktemp -d)"
            trap 'rm -rf "$DOCKER_CONFIG"' EXIT
            printf '%s' "$REGISTRY_PASSWORD" | docker login "$REGISTRY" -u "$REGISTRY_USER" --password-stdin
            docker push "$API_IMAGE"
            docker push "$WEB_IMAGE"
          '''
        }
      }
    }
    stage('Deploy to Azure AKS') {
     when {
    allOf {
        expression { return env.BRANCH_NAME ? env.BRANCH_NAME == 'main' : ['origin/main', 'main'].contains(env.GIT_BRANCH) }
        expression { return params.DEPLOY_TO_AZURE }
    }
}
      steps {
        withCredentials([file(credentialsId: 'shuttle-kubeconfig', variable: 'KUBECONFIG')]) {
          sh 'bash ops/deploy.sh'
        }
      }
    }
  }
  post {
    unsuccessful { sh 'docker compose --profile test logs --no-color mongo api web || true' }
    cleanup { sh 'docker compose --profile test down --volumes --remove-orphans || true' }
  }
}
