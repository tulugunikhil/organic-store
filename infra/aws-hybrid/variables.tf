variable "aws_region" {
  description = "Region for the frontend origin bucket."
  type        = string
  default     = "us-east-1"
}

variable "gcp_api_url" {
  description = "Public GCP Cloud Run API URL, including https://."
  type        = string
}

variable "bucket_name" {
  description = "Globally unique S3 bucket name."
  type        = string
}
