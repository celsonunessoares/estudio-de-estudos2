import os
from waitress import serve

if __name__ == "__main__":
    for key in ("SENHA", "R2_BUCKET_NAME", "R2_ENDPOINT_URL", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY"):
        if not os.environ.get(key, "").strip():
            raise RuntimeError(f"Defina {key} no Render")
    import storage
    from botocore.exceptions import ClientError

    # Um erro de rede ou de autorização não pode iniciar um banco vazio.
    def existe(chave):
        try:
            storage.s3.head_object(Bucket=storage.BUCKET, Key=chave)
        except ClientError as exc:
            if exc.response["Error"]["Code"] in ("404", "NoSuchKey"):
                return False
            raise
        return True

    storage.existe_no_r2 = existe
    from app import app
    serve(app, host="0.0.0.0", port=int(os.getenv("PORT", "10000")), threads=1)
