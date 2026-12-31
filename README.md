# Estúdio de Estudos

Aplicação em português, responsiva (celular, tablet, notebook e desktop), com um único espaço de estudos compartilhado. O administrador entra com a senha pessoal (e-mail em branco na tela de entrada) e é o único que edita o conteúdo. Outras pessoas usam "Solicitar acesso" (nome, e-mail, telefone e senha própria); o cadastro fica pendente até o administrador liberar na tela Usuários (liberar, recusar, editar, desativar e excluir). Usuário liberado entra com e-mail e senha, estuda pelo mesmo conteúdo e não edita, importa nem exclui nada. A tela Ranking mostra, por usuário, acertos, erros, porcentagem de acertos e evolução (últimos 7 dias x 7 dias anteriores); a meta de hoje é pessoal e ajustável de 0 a 30 questões em Configurações. Cada usuário tem progresso individual (histórico, erros, favoritos e meta próprios), perfil com nível e medalhas, ranking geral/30 dias/7 dias, revisão espaçada (1, 3, 7, 15 e 30 dias), gráfico de evolução de 14 dias e busca global. A página inicial é pública e o site pode ser instalado como aplicativo (PWA). Inicia vazia. Os dados do site anterior no navegador não são importados automaticamente. Preserve o navegador e os backups antigos.

## Início rápido com Docker

Na pasta Estudio, execute os comandos abaixo. Na primeira execução, copie a senha gerada no terminal e guarde-a em local seguro. A senha só é exibida na criação do banco.

```sh
docker build -t estudio .
docker run --name meus-estudos -p 127.0.0.1:3000:3000 -v estudos:/dados estudio
```

Abra http://127.0.0.1:3000 e entre com a senha. Para voltar após encerrar o contêiner, use `docker start meus-estudos`. Preserve o volume estudos.

## Execução sem Docker

Instale Python 3.12 e Tesseract OCR 5 (com tesseract no PATH). O modelo de português está incluído. Em ambiente virtual, execute

```sh
python -m pip install -r requirements.txt
python app.py
```

Abra o mesmo endereço acima. No Windows, pode usar py no lugar de python. Os dados ficam na pasta dados. A variável de ambiente SENHA permite definir uma senha forte antes do primeiro início. Depois, vale a senha registrada no SQLite.

## Uso

- A tela Hoje abre com a revisão do dia: meta diária com barra de progresso e dias em sequência, erros pendentes, questões inéditas e o assunto com menor acerto nos últimos 7 dias (mínimo de 3 respostas), cada um com atalho direto para o quiz correspondente.
- Personalize o painel pelo lápis de cada cartão. Acesse Materiais e crie pastas na disciplina. Selecione a pasta superior para criar uma subpasta. Arquivos removidos podem ser recuperados na Lixeira.
- Em Importar Questões, escolha a disciplina. Preencha a planilha modelo ou use blocos numerados com alternativas A) até D), com E) opcional para questões de cinco alternativas, uma por linha, seguidas de RESPOSTA: B e, opcionalmente, COMENTÁRIO: texto. Também é possível terminar com GABARITO em linha própria e pares como 1-B e 2-C abaixo. Confira a prévia. Abra um item para editar e revalide. Copie o texto original antes de sair da tela se houver pendências.
- Também dá para importar um arquivo `.json` (ou colar o JSON na caixa de texto e clicar em Conferir questões). Baixe o modelo em "Baixar modelo JSON". O formato é `{"disciplina": "Teoria do Crime", "questoes": [{"assunto": "Fato típico", "dificuldade": "Média", "enunciado": "...", "alternativas": ["...", "...", "...", "..."], "correta": 2, "comentario": "...", "fonte": "Aula 01", "tags": ["revisão"]}]}`. `correta` aceita o índice da alternativa (0 = A, 1 = B, 2 = C, 3 = D, 4 = E) ou a letra ("A" a "E"); `alternativas` também aceita objeto `{"A": ..., "B": ..., "C": ..., "D": ..., "E": ...}` e a quinta alternativa é opcional em todos os formatos (texto, planilha, CSV e JSON); planilhas antigas sem a coluna E continuam valendo. Se a disciplina do JSON existir no site, ela já vem selecionada na prévia. `fonte` e `tags` são acrescentados ao comentário. Questões incompletas ou duplicadas aparecem na prévia para correção e ficam de fora da importação, sem bloquear as demais. No Banco de Questões, "Exportar JSON" baixa as questões filtradas no mesmo formato (cada questão com sua disciplina, professor, favorita e desativada), pronto para reimportar aqui ou em outra instalação — inclusive um arquivo com várias disciplinas, que a importação distribui entre elas quando os nomes coincidem.
- O reconhecimento de PDFs e a ordem de leitura podem falhar em digitalizações, tabelas e documentos em colunas. Confira enunciados e respostas. A importação de documentos extrai texto. Imagens podem ser anexadas individualmente.
- Confirme cada resposta. Apenas quizzes finalizados entram nas estatísticas. O aproveitamento considera respostas confirmadas. A nota inclui questões em branco no denominador. Os relatórios por disciplina incluem a duração integral de sessões mistas. Para exportar um resultado, clique em Salvar PDF e selecione a opção de PDF na janela de impressão.
- Antes de mudar de dispositivo, pause o quiz e recarregue a página no próximo dispositivo. Evite alterações simultâneas. O servidor rejeita gravações com versão desatualizada.

## Hospedagem e segurança

Para acesso remoto use a mesma instância com disco persistente, proxy reverso com HTTPS, limitação de tentativas de login e variável HTTPS=1. Defina HOST e PORT conforme a hospedagem. Não exponha a porta HTTP diretamente à internet. O servidor mantém o estado em SQLite e arquivos privados em disco. Cada salvamento envia o estado completo, sem os binários. Históricos longos podem tornar a sincronização lenta. Validação de tipo e assinatura não substitui antivírus.

Se usar Cloudflare R2 para armazenamento, configure `R2_BUCKET_NAME`, `R2_ENDPOINT_URL`, `R2_ACCESS_KEY_ID` e `R2_SECRET_ACCESS_KEY` no ambiente da hospedagem. O endpoint deve ser `https://<ACCOUNT_ID>.r2.cloudflarestorage.com`, com o Account ID da conta Cloudflare; mantenha as chaves de acesso como secrets. Se não usar R2, deixe as quatro variáveis sem configurar.

Faça backups pelo menu Configurações e proteja os arquivos ZIP, que contêm material privado sem criptografia. Restaure somente backups próprios. O limite de requisição é 256 MiB e o limite de descompactação é 512 MiB. Para grandes coleções, faça também cópias periódicas de todo o diretório de dados com o servidor parado. Para recuperar a instalação completa, restaure essa pasta com o servidor desligado, preservando antes a pasta atual.

## Testes

Execute `python testes.py`. Para o teste da interface, instale `python -m pip install playwright`, execute `python -m playwright install chromium` e depois `python teste_navegador.py`. Ambos usam bases temporárias.

Ícones Lucide e modelo OCR por.traineddata do projeto tessdata_fast. Licenças incluídas.

## Gerar questões com IA (Gemini)

Na tela Importar Questões, o administrador pode gerar questões com IA (disciplina e assunto da tela, quantidade e dificuldade). As questões caem na prévia de importação para revisão antes de salvar. Para ativar, crie uma chave gratuita em aistudio.google.com/apikey e configure a variável de ambiente `GEMINI_API_KEY` no servidor (no Render: serviço → Environment → Add Environment Variable). Opcionalmente, `GEMINI_MODEL` troca o modelo (padrão `gemini-3.8-flash`). Nunca coloque a chave no código ou no GitHub.
