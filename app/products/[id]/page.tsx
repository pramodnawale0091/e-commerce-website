import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import Header from "../../components/header";
import Footer from "../../components/footer";
import ProductDetails from "../../components/product-details";
import {
  PRODUCTS,
  getLegacyProductUUID,
  getProductById,
  getRelatedProducts,
  isProductId,
  normalizeProductId,
} from "../../data/marketplace";

export function generateStaticParams() {
  return PRODUCTS.map((product) => ({
    id: product.id,
  }));
}

export async function generateMetadata(
  props: PageProps<"/products/[id]">
): Promise<Metadata> {
  const { id } = await props.params;
  const normalizedId = normalizeProductId(id);
  const productId = isProductId(normalizedId)
    ? normalizedId
    : getLegacyProductUUID(normalizedId);
  const product = productId ? getProductById(productId) : undefined;

  if (!product) {
    return {
      title: "Product Not Found — ShopSphere",
    };
  }

  return {
    title: `${product.name} — ShopSphere`,
    description: product.description,
  };
}

export default async function ProductDetailPage(
  props: PageProps<"/products/[id]">
) {
  const { id } = await props.params;
  const normalizedId = normalizeProductId(id);

  if (isProductId(normalizedId)) {
    if (normalizedId !== id) {
      permanentRedirect(`/products/${normalizedId}`);
    }

    const product = getProductById(normalizedId);

    if (!product) {
      notFound();
    }

    const relatedProducts = getRelatedProducts(product, 4);

    return (
      <div className="min-h-screen flex flex-col bg-white text-[#0F172A] overflow-x-clip">
        <Header />
        <main className="flex-1">
          <ProductDetails product={product} relatedProducts={relatedProducts} />
        </main>
        <Footer />
      </div>
    );
  }

  const legacyProductId = getLegacyProductUUID(normalizedId);
  if (legacyProductId) {
    permanentRedirect(`/products/${legacyProductId}`);
  }

  notFound();
}
