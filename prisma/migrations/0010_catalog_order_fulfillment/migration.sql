
CREATE TYPE "CatalogOrderProgress" AS ENUM ('TO_PREPARE', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY', 'COMPLETED');

ALTER TABLE "CatalogSetting"
    ADD COLUMN "pickupLeadTime" TEXT,
    ADD COLUMN "deliveryLeadTime" TEXT;

ALTER TABLE "CatalogOrder"
    ADD COLUMN "leadTime" TEXT,
    ADD COLUMN "progress" "CatalogOrderProgress" NOT NULL DEFAULT 'TO_PREPARE';

CREATE INDEX "CatalogOrder_status_progress_createdAt_idx" ON "CatalogOrder"("status", "progress", "createdAt");

UPDATE "LegalPage"
SET "content" = $catalog_current$Pedidos pelo catálogo

Escolha os produtos, a entrega ou retirada e a forma de pagamento. Confira os dados, os descontos e o total no resumo. Ao abrir o WhatsApp, toque em Enviar para a loja receber a solicitação. A equipe confirma disponibilidade, valor e prazo na conversa. O pagamento é acertado diretamente com a Carro & Casa.

Entrega e retirada

O checkout mostra a taxa da região cadastrada e o prazo, quando definidos. Para uma região com frete a combinar, a equipe informa o valor e o prazo na conversa antes de confirmar. A retirada é feita no endereço da loja, no horário combinado.

Troca, cancelamento e arrependimento

Para solicitar troca, devolução ou cancelamento, fale com a loja pelo WhatsApp ou pelos canais oficiais. Se tiver o código do pedido, informe-o para facilitar o atendimento. Nas compras a distância sujeitas ao direito de arrependimento, o consumidor pode solicitar a desistência no prazo legal de sete dias, nos termos do art. 49 do Código de Defesa do Consumidor.$catalog_current$
WHERE "slug" = 'termos-de-uso' AND "content" = $catalog_original$Estes Termos de Uso regulam o acesso ao site institucional da Carro & Casa. As informações apresentadas têm finalidade informativa e podem ser atualizadas a qualquer momento. O atendimento, disponibilidade de produtos, condições comerciais e demais detalhes são confirmados diretamente pelos canais oficiais da loja. Ao utilizar este site, você concorda em navegar de forma lícita, sem tentar comprometer sua segurança, disponibilidade ou integridade.$catalog_original$;

UPDATE "LegalPage"
SET "content" = $catalog_current$Dados usados no pedido

O catálogo usa nome, telefone, endereço de entrega e forma de pagamento escolhida para preparar o pedido e atender pelo WhatsApp. Quando a compra é em nome de empresa, a mensagem também inclui CNPJ, razão social e a preferência de recebimento da nota fiscal, com o e-mail se informado. O site pode registrar informações básicas de navegação e cliques para acompanhar seu funcionamento.

Dados salvos para próximas compras

Ao escolher Lembrar meus dados neste aparelho, o catálogo guarda os dados do pedido para reutilização. Um cookie vincula o navegador ao cadastro por até 30 dias. Em outro aparelho, a equipe pode liberar o acesso com um link temporário na conversa do pedido. A opção Esquecer neste aparelho encerra o acesso naquele navegador.

Como solicitar acesso, correção ou exclusão

Fale com a loja pelos canais oficiais para solicitar acesso ou correção dos seus dados, ou a exclusão do cadastro salvo. A loja analisa o pedido considerando os registros que precisa manter para atendimento e cumprimento de obrigações legais.$catalog_current$
WHERE "slug" = 'privacidade' AND "content" = $catalog_original$A Carro & Casa valoriza a privacidade dos visitantes. Este site pode coletar dados fornecidos voluntariamente, como mensagens enviadas por canais de contato, além de dados técnicos básicos de navegação. As informações são usadas para atendimento, melhoria da experiência e cumprimento de obrigações legais. Não vendemos dados pessoais. Para dúvidas sobre privacidade, entre em contato pelos canais oficiais da loja.$catalog_original$;
