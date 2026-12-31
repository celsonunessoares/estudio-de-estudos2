import os
import boto3
from botocore.config import Config
from pathlib import Path
from urllib.parse import urlsplit

BUCKET = os.getenv("R2_BUCKET_NAME", "").strip()
ACCESS_KEY_ID = os.getenv("R2_ACCESS_KEY_ID", "").strip()
SECRET_ACCESS_KEY = os.getenv("R2_SECRET_ACCESS_KEY", "").strip()
# O endpoint fixo só entra como reserva quando o R2 está configurado;
# sem as outras variáveis, o site roda local sem R2 (como diz o README).
ENDPOINT_URL = os.getenv("R2_ENDPOINT_URL", "").strip() or (
    "https://3a6d61117ebd4f396c95cd46c3f12bd9.r2.cloudflarestorage.com"
    if BUCKET and ACCESS_KEY_ID and SECRET_ACCESS_KEY
    else ""
)

R2_SETTINGS = {
    "R2_BUCKET_NAME": BUCKET,
    "R2_ENDPOINT_URL": ENDPOINT_URL,
    "R2_ACCESS_KEY_ID": ACCESS_KEY_ID,
    "R2_SECRET_ACCESS_KEY": SECRET_ACCESS_KEY,
}
configured_settings = {name for name, value in R2_SETTINGS.items() if value}
if configured_settings and len(configured_settings) != len(R2_SETTINGS):
    missing_settings = sorted(set(R2_SETTINGS) - configured_settings)
    raise RuntimeError(
        "Configuração do Cloudflare R2 incompleta. Configure: "
        + ", ".join(missing_settings)
    )

if ENDPOINT_URL:
    parsed_endpoint = urlsplit(ENDPOINT_URL)
    hostname = parsed_endpoint.hostname or ""
    suffix = ".r2.cloudflarestorage.com"
    account_id = hostname.removesuffix(suffix)
    if (
        parsed_endpoint.scheme != "https"
        or not account_id
        or "." in account_id
        or len(account_id) > 63
        or parsed_endpoint.username
        or parsed_endpoint.password
        or parsed_endpoint.port
        or parsed_endpoint.path not in ("", "/")
        or parsed_endpoint.query
        or parsed_endpoint.fragment
        or not hostname.endswith(suffix)
    ):
        raise ValueError(
            "R2_ENDPOINT_URL inválido. Use o endpoint S3 do Cloudflare R2 no "
            "formato https://<ACCOUNT_ID>.r2.cloudflarestorage.com, usando o "
            "Account ID da conta (não uma chave de acesso)."
        )

# Sem R2 configurado, nem cria o cliente: boto3 sem credenciais procura
# credenciais do ambiente e pode travar a inicialização local/testes.
s3 = (
    boto3.client(
        "s3",
        endpoint_url=ENDPOINT_URL,
        aws_access_key_id=ACCESS_KEY_ID,
        aws_secret_access_key=SECRET_ACCESS_KEY,
        config=Config(signature_version="s3v4"),
        region_name="auto",
    )
    if BUCKET and ENDPOINT_URL and ACCESS_KEY_ID and SECRET_ACCESS_KEY
    else None
)

def r2_ativo():
    return bool(BUCKET and ENDPOINT_URL and ACCESS_KEY_ID and SECRET_ACCESS_KEY)

def enviar_arquivo(stream_ou_bytes, chave, content_type="application/octet-stream"):
    if not r2_ativo():
        return
    if isinstance(stream_ou_bytes, (bytes, bytearray)):
        s3.put_object(Bucket=BUCKET, Key=chave, Body=stream_ou_bytes, ContentType=content_type)
    else:
        s3.upload_fileobj(stream_ou_bytes, BUCKET, chave, ExtraArgs={"ContentType": content_type})

def baixar_bytes(chave):
    obj = s3.get_object(Bucket=BUCKET, Key=chave)
    return obj["Body"].read()

def existe_no_r2(chave):
    try:
        s3.head_object(Bucket=BUCKET, Key=chave)
        return True
    except Exception:
        return False

def listar_chaves_r2():
    if not r2_ativo():
        return []
    resp = s3.list_objects_v2(Bucket=BUCKET)
    return [o["Key"] for o in resp.get("Contents", [])]

def salvar_db_no_r2(caminho_db: Path):
    if r2_ativo() and caminho_db.exists():
        enviar_arquivo(caminho_db.read_bytes(), "estudio.db", "application/x-sqlite3")

def restaurar_db_do_r2(caminho_db: Path):
    if r2_ativo() and not caminho_db.exists() and existe_no_r2("estudio.db"):
        caminho_db.write_bytes(baixar_bytes("estudio.db"))
