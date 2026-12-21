variable "subscription_id" {
  description = "Azure subscription ID."
  type        = string
}

variable "location" {
  description = "Azure region."
  type        = string
  default     = "centralindia"
}

variable "project_name" {
  description = "Short resource name prefix."
  type        = string
  default     = "pureharvest"
}

variable "environment" {
  description = "Deployment environment."
  type        = string
  default     = "demo"
}

variable "github_repository" {
  description = "GitHub repository in owner/repo format."
  type        = string
  default     = "tulugunikhil/organic-store"
}
