/*
  Warnings:

  - A unique constraint covering the columns `[dedup_key]` on the table `Alerta` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[nombre_estado]` on the table `EstadoAlerta` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[nombre_tipo]` on the table `TipoAlerta` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "Alerta" ADD COLUMN     "dedup_key" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Alerta_dedup_key_key" ON "Alerta"("dedup_key");

-- CreateIndex
CREATE UNIQUE INDEX "EstadoAlerta_nombre_estado_key" ON "EstadoAlerta"("nombre_estado");

-- CreateIndex
CREATE UNIQUE INDEX "TipoAlerta_nombre_tipo_key" ON "TipoAlerta"("nombre_tipo");
