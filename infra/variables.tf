variable "proyecto" {
  description = "Proyecto de GCP donde vive la aplicación."
  type        = string
}

variable "region" {
  description = "Región de Cloud Run, Firestore y Artifact Registry."
  type        = string
  default     = "europe-west1"
}

variable "aplicacion" {
  description = "Nombre de la aplicación: da nombre al servicio de Cloud Run, a la base de Firestore y al repositorio de Artifact Registry."
  type        = string

  # Lo más restrictivo de los tres: la base de Firestore pide de 4 a 63 caracteres, empezar por
  # letra y acabar en letra o número; Cloud Run, como mucho 49.
  validation {
    condition     = can(regex("^[a-z][a-z0-9-]{2,47}[a-z0-9]$", var.aplicacion))
    error_message = "El nombre de la aplicación lleva de 4 a 49 caracteres: minúsculas, números y guiones, empieza por letra y no acaba en guion."
  }
}

variable "cuenta_ejecucion" {
  description = "Cuenta de servicio con la que se ejecuta el servicio de Cloud Run (diverger-run en el proyecto del harness)."
  type        = string

  validation {
    condition     = endswith(var.cuenta_ejecucion, ".iam.gserviceaccount.com")
    error_message = "La cuenta de ejecución tiene que ser una cuenta de servicio (...@<proyecto>.iam.gserviceaccount.com)."
  }
}

variable "cuenta_cloud_deploy" {
  description = "Cuenta de servicio con la que Cloud Deploy prepara y despliega cada versión (diverger-clouddeploy en el proyecto del harness)."
  type        = string

  validation {
    condition     = endswith(var.cuenta_cloud_deploy, ".iam.gserviceaccount.com")
    error_message = "La cuenta de Cloud Deploy tiene que ser una cuenta de servicio (...@<proyecto>.iam.gserviceaccount.com)."
  }
}

variable "almacen_cloud_deploy" {
  description = "Bucket de Cloud Storage donde el CI deja las fuentes de cada versión y Cloud Deploy lo que genera (gs://<proyecto>-clouddeploy en el proyecto del harness)."
  type        = string

  validation {
    condition     = can(regex("^gs://[a-z0-9][a-z0-9._-]{1,61}[a-z0-9]$", var.almacen_cloud_deploy))
    error_message = "El almacén de Cloud Deploy es un bucket, gs://<nombre>, sin carpeta ni barra final."
  }
}

variable "imagen_inicial" {
  description = "Imagen con la que se crea el servicio la primera vez. Después la cambia el despliegue continuo y la infraestructura no la toca."
  type        = string
  default     = "us-docker.pkg.dev/cloudrun/container/hello"
}

variable "google_client_id" {
  description = "ID del cliente OAuth de Google para el inicio de sesión. No es un secreto: el servidor se lo da al navegador."
  type        = string
  default     = ""
}

variable "cuentas_de_servicio" {
  description = "Cuentas de servicio de otros proyectos de GCP que pueden usar la API, por ejemplo la de un sistema que se conecta a la aplicación. Las del proyecto de la aplicación entran sin estar aquí, y cualquier otra recibe 401."
  type        = list(string)
  default     = []

  validation {
    condition     = alltrue([for cuenta in var.cuentas_de_servicio : can(regex("^[^@, ]+@[a-z0-9.-]*gserviceaccount\\.com$", cuenta))])
    error_message = "Cada cuenta es el correo de una cuenta de servicio, en minúsculas y acabado en gserviceaccount.com. Las personas no van en esta lista."
  }
}

variable "variables_entorno" {
  description = "Variables de entorno propias de la aplicación, además de las que pone la plantilla. Van en infra/staging.tfvars, que es del repositorio y no de la plantilla. No son secretos: se ven en la configuración de Cloud Run."
  type        = map(string)
  default     = {}

  validation {
    condition     = alltrue([for nombre in keys(var.variables_entorno) : can(regex("^[A-Z][A-Z0-9_]*$", nombre))])
    error_message = "Los nombres de las variables de entorno van en mayúsculas, con dígitos y guiones bajos, y empiezan por una letra."
  }

  validation {
    condition     = length(setintersection(keys(var.variables_entorno), ["FIRESTORE_DATABASE", "GOOGLE_CLIENT_ID", "CUENTAS_DE_SERVICIO", "PORT"])) == 0
    error_message = "FIRESTORE_DATABASE, GOOGLE_CLIENT_ID, CUENTAS_DE_SERVICIO y PORT los pone la plantilla: no se pueden cambiar con variables_entorno."
  }
}

variable "instancias_maximas" {
  description = "Instancias máximas de Cloud Run: limita el gasto."
  type        = number
  default     = 2

  validation {
    condition     = var.instancias_maximas >= 1 && var.instancias_maximas <= 10
    error_message = "Las instancias máximas van de 1 a 10."
  }
}

variable "acceso_publico" {
  description = "Si el servicio se puede llamar sin identidad de Google Cloud. La aplicación pide su propio inicio de sesión con Google en /api."
  type        = bool
  default     = true
}

variable "proteccion_borrado" {
  description = "Impide borrar el servicio y la base de datos con tofu destroy. En staging de pruebas se apaga para poder tirar la aplicación."
  type        = bool
  default     = true
}

variable "fichero_indices" {
  description = "Fichero con los índices compuestos de Firestore, en el formato de firestore.indexes.json, relativo a infra/."
  type        = string
  default     = "firestore.indexes.json"
}
