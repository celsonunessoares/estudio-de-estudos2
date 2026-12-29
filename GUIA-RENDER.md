# Estúdio de Estudos no Render

O pacote completo usa a revisão pública 6bfeec5 do Space celsothe/estudio-de-estudos. Mantém Flask, Waitress e a interface original. Removi Gradio e Uvicorn das dependências dessa cópia. A imagem instala o modelo português do Debian.

## Publicação pelo GitHub

1. Faça uma cópia da pasta local e exporte um backup dos estudos. Se já houver dados no R2, guarde também uma cópia do bucket. Pause a versão antiga antes de editar os dados na nova.
2. Para manter o código do VS Code, copie apenas Dockerfile.render, iniciar_render.py e render.yaml para a pasta que contém app.py. Confira se storage.py é igual à versão do pacote completo e se requirements.txt inclui waitress e boto3. O arquivo packages.txt.txt não participa do build. Se usar o pacote completo, extraia-o em outra pasta. Preserve as licenças originais do projeto.
3. No VS Code, em Controle do Código-Fonte, confira o repositório de destino e os arquivos. Inclua storage.py, app.py, requirements.txt, static/ e os três arquivos novos. Exclua dados/, .venv/, .env, bancos e credenciais. Faça commit e envie para um repositório privado no GitHub. Se ainda não houver repositório, use Publicar no GitHub e escolha privado.
4. Em https://dashboard.render.com escolha New → Blueprint e conecte o repositório. Confira o plano Free. Se houver conflito de nome, altere name em render.yaml e envie o commit. Use o Blueprint para selecionar Dockerfile.render mesmo se já houver um Dockerfile.
5. Preencha os campos somente no painel seguro do Render. Use SENHA para o primeiro acesso a um banco novo. R2_BUCKET_NAME é o nome do bucket, R2_ENDPOINT_URL segue https://<ID_DA_CONTA>.r2.cloudflarestorage.com sem o nome do bucket. R2_ACCESS_KEY_ID e R2_SECRET_ACCESS_KEY são as credenciais S3 do R2 com leitura, listagem e escrita no bucket. Use um bucket privado exclusivo. Se perdeu a chave secreta, gere outro par no Cloudflare. Confira o nome do bucket antes de publicar.
6. Aplique o Blueprint. Quando aparecer Live, abra o endereço onrender.com e entre. Se o R2 já contiver estudio.db, vale a senha do banco anterior. Se os estudos estavam só na pasta dados, restaure o backup pela interface. Teste salvar uma alteração e um anexo, reinicie o serviço e verifique ambos.

## Cuidados

O plano gratuito pode suspender o serviço ocioso. O disco local é temporário. Use uma única instância e evite edições durante implantações. Duas versões gravando no mesmo bucket podem sobrescrever o banco. Mantenha backups separados. O servidor processa uma requisição por vez para evitar gravações simultâneas. PDFs grandes podem consumir a memória disponível e bloquear outras requisições durante o OCR.
