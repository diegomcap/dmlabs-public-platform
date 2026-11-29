terraform {
  required_version = ">= 1.17.0, < 2.0.0"
}

# Built-in Terraform resource: no cloud provider or credentials.
resource "terraform_data" "hello" {
  input = "Hello from the DMLabs real Terraform CLI"
}

output "message" {
  value = terraform_data.hello.output
}
