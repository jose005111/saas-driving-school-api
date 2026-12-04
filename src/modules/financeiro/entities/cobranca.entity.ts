import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Escola } from '../../escolas/entities/escola.entity';
import { Estudante } from '../../estudantes/entities/estudante.entity';
import { Filial } from '../../escolas/entities/filial.entity';
import { Matricula } from '../../matriculas/entities/matricula.entity';
import { Utilizador } from '../../acesso/entities/utilizador.entity';

@Entity('cobranca')
export class Cobranca {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id!: string;

  @Column({ type: 'uuid', name: 'escola_id' })
  escolaId!: string;

  @Column({ type: 'uuid', name: 'filial_id' })
  filialId!: string;

  @Column({ type: 'uuid', name: 'estudante_id' })
  estudanteId!: string;

  @Column({ type: 'uuid', name: 'matricula_id', nullable: true })
  matriculaId!: string | null;

  @Column({ type: 'uuid', name: 'servico_id', nullable: true })
  servicoId!: string | null;
  @Column({ type: 'varchar', name: 'origem', length: 10 }) origem!: string;

  @Column({ type: 'varchar', name: 'tipo', length: 12 })
  tipo!: string;

  @Column({ type: 'varchar', name: 'descricao', length: 250 })
  descricao!: string;

  @Column({ type: 'smallint', name: 'numero_prestacao', nullable: true })
  numeroPrestacao!: number | null;

  @Column({ type: 'smallint', name: 'total_prestacoes', nullable: true })
  totalPrestacoes!: number | null;

  @Column({ type: 'numeric', name: 'valor', precision: 14, scale: 2 })
  valor!: string;

  @Column({ type: 'date', name: 'data_vencimento' })
  dataVencimento!: string;

  @Column({ type: 'varchar', name: 'estado', length: 8 })
  estado!: string;

  @Column({ type: 'timestamptz', name: 'anulada_em', nullable: true })
  anuladaEm!: Date | null;

  @Column({ type: 'uuid', name: 'anulada_por', nullable: true })
  anuladaPor!: string | null;

  @Column({
    type: 'varchar',
    name: 'motivo_anulacao',
    length: 300,
    nullable: true,
  })
  motivoAnulacao!: string | null;

  @Column({ type: 'uuid', name: 'criado_por', nullable: true })
  criadoPor!: string | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'criado_em' })
  criadoEm!: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'atualizado_em' })
  atualizadoEm!: Date;

  @ManyToOne(() => Escola, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'escola_id' })
  escola?: Escola;

  @ManyToOne(() => Filial, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'filial_id' })
  filial?: Filial;

  @ManyToOne(() => Estudante, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'estudante_id' })
  estudante?: Estudante;

  @ManyToOne(() => Matricula, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'matricula_id' })
  matricula?: Matricula;

  @ManyToOne(() => Utilizador, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'anulada_por' })
  anulada?: Utilizador;

  @ManyToOne(() => Utilizador, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'criado_por' })
  criado?: Utilizador;
}
