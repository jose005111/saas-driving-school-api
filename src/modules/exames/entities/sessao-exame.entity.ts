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
import { Utilizador } from '../../acesso/entities/utilizador.entity';

@Entity('sessao_exame')
export class SessaoExame {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id!: string;

  @Column({ type: 'uuid', name: 'escola_id' })
  escolaId!: string;

  @Column({ type: 'uuid', name: 'filial_id', nullable: true })
  filialId!: string | null;

  @Column({ type: 'uuid', name: 'categoria_id' })
  categoriaId!: string;

  @Column({ type: 'varchar', name: 'tipo', length: 10 })
  tipo!: string;

  @Column({ type: 'date', name: 'data_exame' })
  dataExame!: string;

  @Column({ type: 'time', name: 'hora', nullable: true })
  hora!: string | null;

  @Column({ type: 'varchar', name: 'local', length: 200, nullable: true })
  local!: string | null;

  @Column({
    type: 'varchar',
    name: 'entidade_examinadora',
    length: 150,
    nullable: true,
  })
  entidadeExaminadora!: string | null;

  @Column({ type: 'smallint', name: 'vagas', nullable: true })
  vagas!: number | null;

  @Column({ type: 'varchar', name: 'estado', length: 10 })
  estado!: string;

  @Column({ type: 'text', name: 'observacoes', nullable: true })
  observacoes!: string | null;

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

  @ManyToOne(() => CategoriaCarta, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'categoria_id' })
  categoria?: CategoriaCarta;

  @ManyToOne(() => Utilizador, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'criado_por' })
  criado?: Utilizador;
}
