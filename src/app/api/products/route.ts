import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { type CreateProductInput, getDb } from "@/lib/db";
import { ValidationError } from "@/lib/hotspots";

export async function GET() {
  try {
    return NextResponse.json({ data: getDb().listProducts() });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as CreateProductInput;
    if (!body.name?.trim()) {
      throw new ValidationError("请填写蝴蝶标本商品名称");
    }
    const created = getDb().createProduct({
      name: body.name,
      categoryTag: body.categoryTag || "家居美学",
      priceRange: body.priceRange || "198-298元",
      coreSellingPoints: body.coreSellingPoints || "",
      targetAudience: body.targetAudience || "",
      complianceNote:
        body.complianceNote || "正规人工繁育非保护物种，合法合规流通",
      isDefault: Boolean(body.isDefault),
    });
    return NextResponse.json({ data: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
