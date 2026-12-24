# Configurar a ISO de PSP no Render

O emulador PSP lê a ISO pelo endereço `/psp.iso`. No Render, esse endereço encaminha os pedidos para o objeto R2 definido em `PROCLASH_PSP_ISO_URL`; a ISO não precisa entrar no GitHub nem na imagem Docker.

## Enviar a ISO para o R2

1. No Cloudflare, abra **R2 Object Storage** e entre no bucket usado pelo ProClash.
2. Envie a ISO de PSP com um nome simples, por exemplo `bomba-psp.iso`.
3. Copie a URL pública completa desse objeto. Para produção, use um domínio personalizado do bucket; a URL `r2.dev` serve para desenvolvimento e pode ter limites de uso.

## Apontar o Render para o objeto

1. Abra o serviço ProClash no Render e selecione **Environment**.
2. Adicione a variável `PROCLASH_PSP_ISO_URL` com a URL pública completa do objeto R2.
3. Selecione **Save, rebuild, and deploy** (ou **Save and deploy** se o código já estiver publicado).
4. Depois do deploy, abra `https://SEU-SERVICO.onrender.com/psp.iso`. A resposta deve iniciar o download ou mostrar dados da ISO, não uma página 404.
5. Abra o ProClash e use **Jogar a versão PSP no navegador**. O EmulatorJS baixa o core PSP na primeira abertura.

Mantenha `PROCLASH_ISO_URL` como está enquanto quiser preservar a URL da ISO antiga de PS2. O jogo PSP usa a nova variável `PROCLASH_PSP_ISO_URL`.

## Limite atual da migração

O PPSSPP via EmulatorJS inicia a ISO e fornece controles para celular. A integração de placar, cronômetro e liquidação de apostas do ProClash ainda lê memória específica do jogo de PS2 e não acompanha uma partida PSP. Use a tela PSP para jogar; resultados e apostas não serão atualizados por essa partida.
