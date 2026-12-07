import { StoreQuoteDetail, type QuoteDetailProps } from "@/components/admin/store-quote-detail";

export default function SalesOrderPage(props: QuoteDetailProps) {
  return <StoreQuoteDetail {...props} orders />;
}
