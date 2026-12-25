# Configurar a ISO de PSP no Render

Os botões de partida do ProClash abrem a configuração, sorteiam o adversário e começam a preparar o PPSSPP em segundo plano durante a roleta. Ao confirmar, a mesma instância aparece em tela cheia, com barra de progresso para os downloads. O PPSSPP recebe a ISO em `/psp.iso` e usa espanhol. Quando há um estado salvo, a barra do emulador fica oculta.

## Criar o estado inicial da partida

O estado de 40 MiB já está no R2 como `quick-match.state`; `PROCLASH_PSP_STATE_URL` aponta para ele. A tela normal o carrega automaticamente. Para criar uma revisão do estado, abra `/psp.html?setup=1`, navegue até a partida rápida estar configurada e use **Save State** na barra do EmulatorJS. Coloque o arquivo salvo em `PSP que quero colocar/PPSSPP_STATE/quick-match.state` para teste local; envie a revisão ao R2 e atualize `PROCLASH_PSP_STATE_URL` no Render.

Sem esse arquivo, o jogo abre na tela inicial do PES.

## Enviar a ISO para o R2

O objeto usado no bucket `proclash-iso` é `bomba-psp.iso`, com 1.805.778.944 bytes. A ISO foi verificada como PSP e identifica `Pro Evolution Soccer 2012`, serial `ULUS10586`. O save e as texturas `LUCAS004` do arquivo anterior não são carregados porque pertencem a outro ID de jogo.

## Apontar o Render para o objeto

1. O Dockerfile define `PROCLASH_PSP_ISO_URL` e `PROCLASH_PSP_STATE_URL` para os objetos publicados. Um deploy do GitHub aplica esses padrões automaticamente, salvo se o serviço tiver valores explícitos no painel.
2. Se houver URLs antigas no Render, atualize `PROCLASH_PSP_ISO_URL` para `https://pub-6856496d7d524a94ab080cc1f490f83b.r2.dev/bomba-psp.iso` e `PROCLASH_PSP_STATE_URL` para `https://pub-6856496d7d524a94ab080cc1f490f83b.r2.dev/quick-match.state`.
3. Selecione **Save, rebuild, and deploy**. Depois, `https://SEU-SERVICO.onrender.com/psp.iso` deve responder com a ISO e aceitar pedidos de faixa.
4. Abra o ProClash, escolha partida normal ou pênaltis, sorteie o adversário e abra o PSP. O EmulatorJS busca o core na primeira abertura.

A ISO tem 1,81 GB. O EmulatorJS guarda ROM e core no cache do navegador, com limite configurado em 2 GB; a primeira abertura mostra o progresso do download, e as seguintes podem reutilizar esse cache enquanto o navegador preservar o armazenamento local.

O bucket está usando o domínio público `r2.dev`, que a Cloudflare limita para desenvolvimento. Para tráfego de produção, troque os valores por um domínio personalizado do bucket.

## Limite atual da migração

O PPSSPP via EmulatorJS carrega o estado e fornece controles para celular. O estado salvo determina o que já está selecionado na partida; a roleta do ProClash ainda não altera a memória desse estado para trocar o adversário. Placar e liquidação de apostas do ProClash não são atualizados automaticamente.
