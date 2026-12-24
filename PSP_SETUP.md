# Configurar a ISO de PSP no Render

Os botões de partida do ProClash abrem a configuração, sorteiam o adversário e passam o confronto para o Bomba Patch PSP. O PPSSPP recebe a ISO em `/psp.iso` e o save/texturas em `/psp-data.zip`. O PPSSPP está configurado em espanhol e o core abre a ISO automaticamente.

## Enviar a ISO para o R2

Os objetos já publicados no bucket `proclash-iso` são `bomba-psp.iso` e `bomba-psp-data.zip`. O segundo contém o save `FL0400001000` e as texturas do jogo `LUCAS004`, identificador encontrado no `PARAM.SFO` da ISO.

## Apontar o Render para o objeto

1. O Dockerfile já define `PROCLASH_PSP_ISO_URL` e `PROCLASH_PSP_DATA_URL` para os objetos publicados. Um deploy do GitHub aplica esses padrões automaticamente, salvo se o serviço já tiver valores explícitos no painel.
2. Se houver valores antigos ou vazios no Render, abra **Environment** e atualize os dois valores para os endereços `https://pub-6856496d7d524a94ab080cc1f490f83b.r2.dev/bomba-psp.iso` e `https://pub-6856496d7d524a94ab080cc1f490f83b.r2.dev/bomba-psp-data.zip`.
3. Selecione **Save, rebuild, and deploy**. Depois, `https://SEU-SERVICO.onrender.com/psp.iso` deve responder com a ISO e aceitar pedidos de faixa.
4. Abra o ProClash, escolha partida normal ou pênaltis, sorteie o adversário e abra o PSP. O EmulatorJS busca o core na primeira abertura.

O bucket está usando o domínio público `r2.dev`, que a Cloudflare limita para desenvolvimento. Para tráfego de produção, troque os valores por um domínio personalizado do bucket.

## Limite atual da migração

O PPSSPP via EmulatorJS inicia a ISO e fornece controles para celular. O confronto sorteado aparece na tela PSP. A ISO ainda abre no menu próprio do jogo; a confirmação automática dos times nos menus PSP precisa ser mapeada para esta versão do patch. Placar e liquidação de apostas do ProClash não são atualizados automaticamente: essa integração dependia de ler memória específica do PS2.
