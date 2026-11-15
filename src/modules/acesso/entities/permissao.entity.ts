import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('permissao')
export class Permissao {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id!: string;

  @Column({ type: 'varchar', name: 'codigo', length: 80 })
  codigo!: string;

  @Column({ type: 'varchar', name: 'modulo', length: 40 })
  modulo!: string;

  @Column({ type: 'varchar', name: 'descricao', length: 250 })
  descricao!: string;

  @Column({ type: 'boolean', name: 'sensivel' })
  sensivel!: boolean;

  @CreateDateColumn({ type: 'timestamptz', name: 'criado_em' })
  criadoEm!: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'atualizado_em' })
  atualizadoEm!: Date;
}
