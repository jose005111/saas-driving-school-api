import { Entity, PrimaryColumn, Column } from 'typeorm';

@Entity({ name: 'vw_progresso_matricula', synchronize: false })
export class ProgressoMatriculaView {
  @PrimaryColumn({ type: 'uuid', name: 'matricula_id', nullable: false })
  matriculaId!: string;

  @Column({ type: 'uuid', name: 'escola_id', nullable: true })
  escolaId!: string | null;

  @Column({ type: 'uuid', name: 'estudante_id', nullable: true })
  estudanteId!: string | null;

  @Column({ type: 'uuid', name: 'categoria_id', nullable: true })
  categoriaId!: string | null;

  @Column({ type: 'varchar', name: 'estado', nullable: true })
  estado!: string | null;

  @Column({ type: 'smallint', name: 'aulas_teoricas_minimas', nullable: true })
  aulasTeoricasMinimas!: number | null;

  @Column({ type: 'smallint', name: 'aulas_praticas_minimas', nullable: true })
  aulasPraticasMinimas!: number | null;

  @Column({
    type: 'integer',
    name: 'aulas_teoricas_frequentadas',
    nullable: true,
  })
  aulasTeoricasFrequentadas!: number | null;

  @Column({
    type: 'integer',
    name: 'aulas_praticas_realizadas',
    nullable: true,
  })
  aulasPraticasRealizadas!: number | null;

  @Column({ type: 'integer', name: 'aulas_praticas_agendadas', nullable: true })
  aulasPraticasAgendadas!: number | null;

  @Column({ type: 'integer', name: 'percentual_teorico', nullable: true })
  percentualTeorico!: number | null;

  @Column({ type: 'integer', name: 'percentual_pratico', nullable: true })
  percentualPratico!: number | null;

  @Column({ type: 'numeric', name: 'media_notas', nullable: true })
  mediaNotas!: string | null;

  @Column({ type: 'boolean', name: 'exame_teorico_aprovado', nullable: true })
  exameTeoricoAprovado!: boolean | null;

  @Column({ type: 'boolean', name: 'exame_pratico_aprovado', nullable: true })
  examePraticoAprovado!: boolean | null;

  @Column({ type: 'varchar', name: 'processo_carta_estado', nullable: true })
  processoCartaEstado!: string | null;

  @Column({ type: 'numeric', name: 'valor_liquido', nullable: true })
  valorLiquido!: string | null;

  @Column({ type: 'numeric', name: 'valor_pago', nullable: true })
  valorPago!: string | null;

  @Column({ type: 'numeric', name: 'valor_em_aberto', nullable: true })
  valorEmAberto!: string | null;

  @Column({ type: 'numeric', name: 'valor_em_atraso', nullable: true })
  valorEmAtraso!: string | null;
}
