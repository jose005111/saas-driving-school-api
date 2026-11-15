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
import { Utilizador } from '../../acesso/entities/utilizador.entity';
import { Veiculo } from './veiculo.entity';

@Entity('veiculo_manutencao')
export class VeiculoManutencao {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id!: string;

  @Column({ type: 'uuid', name: 'escola_id' })
  escolaId!: string;

  @Column({ type: 'uuid', name: 'veiculo_id' })
  veiculoId!: string;

  @Column({ type: 'varchar', name: 'tipo', length: 12 })
  tipo!: string;

  @Column({ type: 'varchar', name: 'descricao', length: 400 })
  descricao!: string;

  @Column({ type: 'date', name: 'data_manutencao' })
  dataManutencao!: string;

  @Column({ type: 'numeric', name: 'custo', precision: 14, scale: 2 })
  custo!: string;

  @Column({ type: 'integer', name: 'quilometragem', nullable: true })
  quilometragem!: number | null;

  @Column({ type: 'varchar', name: 'oficina', length: 150, nullable: true })
  oficina!: string | null;

  @Column({ type: 'date', name: 'proxima_data', nullable: true })
  proximaData!: string | null;

  @Column({ type: 'integer', name: 'proxima_quilometragem', nullable: true })
  proximaQuilometragem!: number | null;

  @Column({ type: 'uuid', name: 'criado_por', nullable: true })
  criadoPor!: string | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'criado_em' })
  criadoEm!: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'atualizado_em' })
  atualizadoEm!: Date;

  @ManyToOne(() => Escola, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'escola_id' })
  escola?: Escola;

  @ManyToOne(() => Veiculo, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'veiculo_id' })
  veiculo?: Veiculo;

  @ManyToOne(() => Utilizador, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'criado_por' })
  criado?: Utilizador;
}
