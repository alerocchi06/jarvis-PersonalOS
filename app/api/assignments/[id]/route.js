import { NextResponse } from "next/server";
import { deleteAssignment } from "@/lib/store";

export async function DELETE(request, { params }) {
  const { id } = await params;
  try {
    await deleteAssignment(id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("cancellazione incarico fallita:", error);
    return NextResponse.json({ error: error.message || "cancellazione fallita" }, { status: 500 });
  }
}
