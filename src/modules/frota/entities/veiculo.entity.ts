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
import { CategoriaCarta } from '../../formacao/entities/categoria-carta.entity';
import { Escola } from '../../escolas/entities/escola.entity';
import { Filial } from '../../escolas/entities/filial.entity';

@Entity('veiculo')
export class Veiculo {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id!: string;

  @Column({ type: 'uuid', name: 'escola_id' })
  escolaId!: string;

  @Column({ type: 'uuid', name: 'filial_id' })
  filialId!: string;

  @Column({ type: 'uuid', name: 'categoria_id', nullable: true })
  categoriaId!: string | null;

  @Column({ type: 'varchar', name: 'placa', length: 20 })
  placa!: string;

  @Column({ type: 'varchar', name: 'marca', length: 60 })
  marca!: string;

  @Column({ type: 'varchar', name: 'modelo', length: 60 })
  modelo!: string;

  @Column({ type: 'varchar', name: 'foto_key', length: 400, nullable: true })
  fotoKey!: string | null;

  @Column({ type: 'smallint', name: 'ano_fabrico', nullable: true })
  anoFabrico!: number | null;

  @Column({ type: 'varchar', name: 'cor', length: 30, nullable: true })
  cor!: string | null;

  @Column({ type: 'varchar', name: 'combustivel', length: 10, nullable: true })
  combustivel!: string | null;

  @Column({ type: 'varchar', name: 'transmissao', length: 10, nullable: true })
  transmissao!: string | null;

  @Column({ type: 'boolean', name: 'dupla_comando' })
  duplaComando!: boolean;

  @Column({ type: 'varchar', name: 'chassi', length: 40, nullable: true })
  chassi!: string | null;

  @Column({ type: 'integer', name: 'quilometragem_atual' })
  quilometragemAtual!: number;

  @Column({ type: 'date', name: 'data_aquisicao', nullable: true })
  dataAquisicao!: string | null;

  @Column({ type: 'varchar', name: 'estado', length: 15 })
  estado!: string;

  @Column({ type: 'text', name: 'observacoes', nullable: true })
  observacoes!: string | null;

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

  @ManyToOne(() => CategoriaCarta, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'categoria_id' })
  categoria?: CategoriaCarta;
}
