import { Entity, PrimaryColumn, Column } from 'typeorm';

@Entity({ name: 'vw_cobranca', synchronize: false })
export class CobrancaView {
  @PrimaryColumn({ type: 'uuid', name: 'id', nullable: false })
  id!: string;

  @Column({ type: 'uuid', name: 'escola_id', nullable: true })
  escolaId!: string | null;

  @Column({ type: 'uuid', name: 'filial_id', nullable: true })
  filialId!: string | null;

  @Column({ type: 'uuid', name: 'estudante_id', nullable: true })
  estudanteId!: string | null;

  @Column({ type: 'uuid', name: 'matricula_id', nullable: true })
  matriculaId!: string | null;

  @Column({ type: 'varchar', name: 'tipo', nullable: true })
  tipo!: string | null;

  @Column({ type: 'varchar', name: 'descricao', nullable: true })
  descricao!: string | null;

  @Column({ type: 'smallint', name: 'numero_prestacao', nullable: true })
  numeroPrestacao!: number | null;

  @Column({ type: 'smallint', name: 'total_prestacoes', nullable: true })
  totalPrestacoes!: number | null;

  @Column({ type: 'numeric', name: 'valor', nullable: true })
  valor!: string | null;

  @Column({ type: 'date', name: 'data_vencimento', nullable: true })
  dataVencimento!: string | null;

  @Column({ type: 'varchar', name: 'estado', nullable: true })
  estado!: string | null;

  @Column({ type: 'numeric', name: 'valor_pago', nullable: true })
  valorPago!: string | null;

  @Column({ type: 'numeric', name: 'saldo', nullable: true })
  saldo!: string | null;

  @Column({ type: 'text', name: 'situacao', nullable: true })
  situacao!: string | null;
}
