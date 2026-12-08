import type { OutboxMessage } from "../domain/entities/OutboxMessage"
import type { IMessageGateway } from "../domain/repositories/IMessageGateway"
import type { INetworkService } from "../domain/repositories/INetworkService"
import type { IOutboxRepository } from "../domain/repositories/IOutboxRepository"

export interface FetchCrewMessagesResult{
    readonly offline: boolean,
    readonly received: readonly OutboxMessage[]
}

export class FetchCrewMessagesUseCase {
    constructor(
    private readonly outboxRepository: IOutboxRepository,
    private readonly messageGateway: IMessageGateway,
    private readonly networkService: INetworkService
    ){}

    async execute(crewId:string): Promise<FetchCrewMessagesResult>{
        if(await this.networkService.isOnline() === false){
            return {offline:true, received:[]}
        }
        const local = await this.outboxRepository.getForCrew(crewId)
        const knownIds = new Set(local.map((m) => m.id))
        const remote = await this.messageGateway.fetchForCrew(crewId, null)
        const received: OutboxMessage[] = [];
        for(const message of remote){
            if(!knownIds.has(message.id)){
                await this.outboxRepository.enqueue(message)
                received.push(message)
            }
        }
        return {offline:false, received}
    }

}


