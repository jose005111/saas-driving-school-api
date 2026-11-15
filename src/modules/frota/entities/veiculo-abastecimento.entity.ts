import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Escola } from '../../escolas/entities/escola.entity';
import { Utilizador } from '../../acesso/entities/utilizador.entity';
import { Veiculo } from './veiculo.entity';

@Entity('veiculo_abastecimento')
export class VeiculoAbastecimento {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id!: string;

  @Column({ type: 'uuid', name: 'escola_id' })
  escolaId!: string;

  @Column({ type: 'uuid', name: 'veiculo_id' })
  veiculoId!: string;

  @Column({ type: 'date', name: 'data_abastecimento' })
  dataAbastecimento!: string;

  @Column({ type: 'numeric', name: 'litros', precision: 8, scale: 2 })
  litros!: string;

  @Column({ type: 'numeric', name: 'valor', precision: 14, scale: 2 })
  valor!: string;

  @Column({ type: 'integer', name: 'quilometragem', nullable: true })
  quilometragem!: number | null;

  @Column({ type: 'varchar', name: 'posto', length: 120, nullable: true })
  posto!: string | null;

  @Column({ type: 'uuid', name: 'criado_por', nullable: true })
  criadoPor!: string | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'criado_em' })
  criadoEm!: Date;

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
