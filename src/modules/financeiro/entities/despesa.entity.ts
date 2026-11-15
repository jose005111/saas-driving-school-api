import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Escola } from '../../escolas/entities/escola.entity';
import { Filial } from '../../escolas/entities/filial.entity';
import { Utilizador } from '../../acesso/entities/utilizador.entity';
import { Veiculo } from '../../frota/entities/veiculo.entity';

@Entity('despesa')
export class Despesa {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id!: string;

  @Column({ type: 'uuid', name: 'escola_id' })
  escolaId!: string;

  @Column({ type: 'uuid', name: 'filial_id' })
  filialId!: string;

  @Column({ type: 'uuid', name: 'veiculo_id', nullable: true })
  veiculoId!: string | null;

  @Column({ type: 'varchar', name: 'categoria', length: 15 })
  categoria!: string;

  @Column({ type: 'varchar', name: 'descricao', length: 250 })
  descricao!: string;

  @Column({ type: 'numeric', name: 'valor', precision: 14, scale: 2 })
  valor!: string;

  @Column({ type: 'date', name: 'data_despesa' })
  dataDespesa!: string;

  @Column({ type: 'varchar', name: 'fornecedor', length: 150, nullable: true })
  fornecedor!: string | null;

  @Column({
    type: 'varchar',
    name: 'comprovativo_key',
    length: 400,
    nullable: true,
  })
  comprovativoKey!: string | null;

  @Column({ type: 'uuid', name: 'criado_por', nullable: true })
  criadoPor!: string | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'criado_em' })
  criadoEm!: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'atualizado_em' })
  atualizadoEm!: Date;

  @DeleteDateColumn({
    type: 'timestamptz',
    name: 'eliminado_em',
    nullable: true,
  })
  eliminadoEm!: Date | null;

  @ManyToOne(() => Escola, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'escola_id' })
  escola?: Escola;

  @ManyToOne(() => Filial, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'filial_id' })
  filial?: Filial;

  @ManyToOne(() => Veiculo, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'veiculo_id' })
  veiculo?: Veiculo;

  @ManyToOne(() => Utilizador, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'criado_por' })
  criado?: Utilizador;
}
