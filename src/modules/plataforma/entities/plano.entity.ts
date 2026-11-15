import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('plano')
export class Plano {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id!: string;

  @Column({ type: 'varchar', name: 'codigo', length: 30 })
  codigo!: string;

  @Column({ type: 'varchar', name: 'nome', length: 100 })
  nome!: string;

  @Column({ type: 'varchar', name: 'descricao', length: 300, nullable: true })
  descricao!: string | null;

  @Column({ type: 'numeric', name: 'preco_mensal', precision: 14, scale: 2 })
  precoMensal!: string;

  @Column({ type: 'integer', name: 'limite_estudantes', nullable: true })
  limiteEstudantes!: number | null;

  @Column({ type: 'integer', name: 'limite_utilizadores', nullable: true })
  limiteUtilizadores!: number | null;

  @Column({ type: 'integer', name: 'limite_filiais', nullable: true })
  limiteFiliais!: number | null;

  @Column({ type: 'boolean', name: 'ativo' })
  ativo!: boolean;

  @CreateDateColumn({ type: 'timestamptz', name: 'criado_em' })
  criadoEm!: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'atualizado_em' })
  atualizadoEm!: Date;
}
