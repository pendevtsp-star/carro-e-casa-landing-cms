
import { FormInput } from "@/components/admin/form-input";
import { CurrencyInput } from "@/components/catalog/currency-input";
import { promotionDateInput } from "@/lib/catalog-promotions";

type PromotionPeriod = { promotionStart: Date | null; promotionEnd: Date | null };

export function PromotionPeriodFields({ product }: { product?: PromotionPeriod | null }) {
  return <>
    <FormInput label="Início (opcional)" name="promotionStart" type="datetime-local" defaultValue={promotionDateInput(product?.promotionStart)}
      help="Horário da loja. Em branco, começa agora." />
    <FormInput label="Fim (opcional)" name="promotionEnd" type="datetime-local" defaultValue={promotionDateInput(product?.promotionEnd)} />
  </>;
}

export function PromotionFields({ product, required = false }: {
  product?: (PromotionPeriod & { promotionPrice: number | null }) | null;
  required?: boolean;
}) {
  return <>
    <CurrencyInput label="Preço promocional" name="promotionPrice" cents={product?.promotionPrice} required={required} />
    <PromotionPeriodFields product={product} />
  </>;
}
