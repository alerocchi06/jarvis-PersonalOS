import { NextResponse } from "next/server";
import { deleteRestaurant } from "@/lib/store";

export async function DELETE(request, { params }) {
  try {

    const { id } = await params;
    await deleteRestaurant(id);
    return NextResponse.json({ ok: true });

  } catch (error) {
    console.error("DELETE /api/restaurants/[id] fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}
