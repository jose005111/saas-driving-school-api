import { Entity, PrimaryColumn, Column } from 'typeorm';

@Entity({ name: 'vw_turma_resumo', synchronize: false })
export class TurmaResumoView {
  @PrimaryColumn({ type: 'uuid', name: 'turma_id', nullable: false })
  turmaId!: string;

  @Column({ type: 'uuid', name: 'escola_id', nullable: true })
  escolaId!: string | null;

  @Column({ type: 'smallint', name: 'ano', nullable: true })
  ano!: number | null;

  @Column({ type: 'varchar', name: 'estado', nullable: true })
  estado!: string | null;

  @Column({ type: 'smallint', name: 'vagas', nullable: true })
  vagas!: number | null;

  @Column({ type: 'integer', name: 'vagas_ocupadas', nullable: true })
  vagasOcupadas!: number | null;

  @Column({ type: 'integer', name: 'vagas_livres', nullable: true })
  vagasLivres!: number | null;

  @Column({ type: 'integer', name: 'aulas_total', nullable: true })
  aulasTotal!: number | null;

  @Column({ type: 'integer', name: 'aulas_realizadas', nullable: true })
  aulasRealizadas!: number | null;
}
