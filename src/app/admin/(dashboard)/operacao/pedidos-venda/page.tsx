import { StoreQuoteList, type QuoteListProps } from "@/components/admin/store-quote-list";

export default function SalesOrderListPage(props: QuoteListProps) {
  return <StoreQuoteList {...props} orders />;
}
