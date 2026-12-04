import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('servico_cobravel')
export class ServicoCobravel {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ type: 'uuid', name: 'escola_id' }) escolaId!: string;
  @Column({ type: 'varchar', length: 30 }) codigo!: string;
  @Column({ type: 'varchar', length: 150 }) nome!: string;
  @Column({ type: 'varchar', length: 12 }) tipo!: string;
  @Column({ type: 'numeric', precision: 14, scale: 2 }) valor!: string;
  @Column({ type: 'boolean' }) ativo!: boolean;
  @Column({ type: 'boolean', name: 'cobrar_na_matricula' })
  cobrarNaMatricula!: boolean;
  @CreateDateColumn({ type: 'timestamptz', name: 'criado_em' }) criadoEm!: Date;
  @UpdateDateColumn({ type: 'timestamptz', name: 'atualizado_em' })
  atualizadoEm!: Date;
  @DeleteDateColumn({
    type: 'timestamptz',
    name: 'eliminado_em',
    nullable: true,
  })
  eliminadoEm!: Date | null;
}
