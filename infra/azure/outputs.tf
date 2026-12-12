output "resource_group_name" {
  value = azurerm_resource_group.main.name
}

output "container_app_environment_name" {
  value = azurerm_container_app_environment.main.name
}

output "acr_login_server" {
  value = azurerm_container_registry.main.login_server
}

output "github_deployer_client_id" {
  value = azurerm_user_assigned_identity.github.client_id
}

output "tenant_id" {
  value = data.azurerm_client_config.current.tenant_id
}

output "subscription_id" {
  value = var.subscription_id
}

output "api_container_app_name" {
  value = azurerm_container_app.api.name
}

output "web_container_app_name" {
  value = azurerm_container_app.web.name
}

output "web_fqdn" {
  value = azurerm_container_app.web.latest_revision_fqdn
}
